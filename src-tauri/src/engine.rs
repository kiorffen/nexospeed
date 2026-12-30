use crate::models::{HistoryRecord, NetworkMeta, SpeedNode, SpeedProgressEvent};
use crate::storage;
use chrono::Local;
use futures_util::{stream, StreamExt};
use reqwest::{header, Client, ClientBuilder};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use tokio::net::{lookup_host, TcpStream};
use url::Url;

const EVENT_NAME: &str = "speedtest:progress";
const DL_WARMUP_SECS: f64 = 1.2;
const DL_TOTAL_SECS: f64 = 8.0;
const UL_WARMUP_SECS: f64 = 1.0;
const UL_TOTAL_SECS: f64 = 6.5;
const TICK_MS: u64 = 120;
const PING_SAMPLES: usize = 6;
const UPLOAD_CHUNK_BYTES: usize = 64 * 1024;
const UPLOAD_CHUNKS_PER_REQ: usize = 16; // 1 MB per POST request（减小突发抖动）
const RANGE_CHUNK_BYTES: u64 = 64 * 1024 * 1024; // 64 MB 分段 Range 下载，命中镜像站缓存

pub fn build_client(bypass_proxy: bool, timeout_secs: u64) -> Result<Client, String> {
    let mut headers = header::HeaderMap::new();
    headers.insert(
        header::ACCEPT_ENCODING,
        header::HeaderValue::from_static("identity"),
    );
    headers.insert(
        header::CACHE_CONTROL,
        header::HeaderValue::from_static("no-cache"),
    );

    let mut builder = ClientBuilder::new()
        .default_headers(headers)
        .timeout(Duration::from_secs(timeout_secs))
        .connect_timeout(Duration::from_secs(6))
        .pool_max_idle_per_host(32)
        .user_agent("NexoSpeed/0.2.0");

    if bypass_proxy {
        builder = builder.no_proxy();
    }

    builder
        .build()
        .map_err(|e| format!("初始化 HTTP 客户端失败: {e}"))
}

fn detect_proxy_env() -> (bool, Option<String>) {
    for key in [
        "HTTPS_PROXY",
        "https_proxy",
        "HTTP_PROXY",
        "http_proxy",
        "ALL_PROXY",
        "all_proxy",
    ] {
        if let Ok(val) = std::env::var(key) {
            if !val.trim().is_empty() {
                return (true, Some(format!("{key} 已设置")));
            }
        }
    }
    (false, None)
}

async fn fetch_domestic_ip(client: &Client) -> (Option<String>, Option<String>) {
    let Ok(resp) = client.get("https://myip.ipip.net").send().await else {
        return (None, None);
    };
    let Ok(text) = resp.text().await else {
        return (None, None);
    };
    // 示例："当前 IP：240e:...  来自于：中国 上海 上海  电信"
    let trimmed = text.trim();
    if let Some(after_ip) = trimmed.strip_prefix("当前 IP：") {
        let mut parts = after_ip.split("来自于：");
        let ip = parts.next().map(|s| s.trim().to_string());
        let info = parts
            .next()
            .map(|s| s.split_whitespace().collect::<Vec<_>>().join(" "));
        return (ip, info);
    }
    (None, None)
}

async fn fetch_cf_trace(client: &Client) -> (String, String, String) {
    if let Ok(resp) = client
        .get("https://www.cloudflare.com/cdn-cgi/trace")
        .send()
        .await
    {
        if let Ok(text) = resp.text().await {
            let mut ip = String::new();
            let mut colo = "-".to_string();
            let mut country = "-".to_string();
            for line in text.lines() {
                if let Some(v) = line.strip_prefix("ip=") {
                    ip = v.trim().to_string();
                } else if let Some(v) = line.strip_prefix("colo=") {
                    colo = v.trim().to_string();
                } else if let Some(v) = line.strip_prefix("loc=") {
                    country = v.trim().to_string();
                }
            }
            if !ip.is_empty() {
                return (ip, colo, country);
            }
        }
    }
    ("未知".to_string(), "-".to_string(), "-".to_string())
}

pub async fn fetch_network_meta(bypass_proxy: bool) -> NetworkMeta {
    let (proxy_suspected, proxy_env_hint) = detect_proxy_env();
    let client = match build_client(bypass_proxy, 5) {
        Ok(c) => c,
        Err(_) => {
            return NetworkMeta {
                proxy_suspected,
                proxy_env_hint,
                ..Default::default()
            }
        }
    };

    // 并行探测国内直连出口与海外 Cloudflare 出口，精准识别透明代理/分流（如 Clash TUN）
    let (dom_res, cf_res) = tokio::join!(fetch_domestic_ip(&client), fetch_cf_trace(&client));
    let (domestic_ip, domestic_info) = dom_res;
    let (cf_ip, cf_colo, cf_country) = cf_res;

    let split_proxy_detected = match (&domestic_ip, cf_country.as_str()) {
        (Some(_), c) if c != "-" && c != "CN" => true,
        _ => false,
    };

    let (exit_ip, isp) = if let (Some(ref dip), Some(ref dinfo)) = (&domestic_ip, &domestic_info) {
        (dip.clone(), dinfo.clone())
    } else {
        (cf_ip, "Cloudflare Trace".to_string())
    };

    NetworkMeta {
        exit_ip,
        isp,
        colo: cf_colo,
        country: cf_country,
        domestic_ip,
        domestic_info,
        split_proxy_detected,
        proxy_suspected: proxy_suspected || split_proxy_detected,
        proxy_env_hint,
    }
}

fn round1(v: f64) -> f64 {
    (v * 10.0).round() / 10.0
}

fn median(mut values: Vec<f64>) -> f64 {
    if values.is_empty() {
        return 0.0;
    }
    values.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let mid = values.len() / 2;
    if values.len() % 2 == 0 {
        (values[mid - 1] + values[mid]) / 2.0
    } else {
        values[mid]
    }
}

fn compute_jitter(samples: &[f64]) -> f64 {
    if samples.len() < 2 {
        return 0.0;
    }
    let sum: f64 = samples.windows(2).map(|w| (w[1] - w[0]).abs()).sum();
    sum / (samples.len() - 1) as f64
}

fn compute_grade(idle: f64, loaded_dl: f64, loaded_ul: f64) -> String {
    if idle <= 0.0 {
        return "-".to_string();
    }
    let dl_delta = if loaded_dl > 0.0 {
        (loaded_dl - idle).max(0.0)
    } else {
        0.0
    };
    let ul_delta = if loaded_ul > 0.0 {
        (loaded_ul - idle).max(0.0)
    } else {
        0.0
    };
    let worst = dl_delta.max(ul_delta);
    if worst < 15.0 {
        "A+".to_string()
    } else if worst < 30.0 {
        "A".to_string()
    } else if worst < 60.0 {
        "B".to_string()
    } else if worst < 120.0 {
        "C".to_string()
    } else {
        "D".to_string()
    }
}

/// 轻量 RTT 探针：优先 HEAD 或 Range 0-0，严防误拉取数 GB 大文件
async fn probe_once(client: &Client, url: &str) -> Option<f64> {
    let start = Instant::now();
    let resp = client
        .get(url)
        .header(header::RANGE, "bytes=0-1023")
        .send()
        .await
        .ok()?;
    if !resp.status().is_success() && !resp.status().is_redirection() {
        return None;
    }
    let elapsed_ms = start.elapsed().as_secs_f64() * 1000.0;
    // 只读最多 1 chunk 避免大响应拖慢探针
    let mut s = resp.bytes_stream();
    let _ = tokio::time::timeout(Duration::from_millis(600), s.next()).await;
    Some(elapsed_ms)
}

async fn measure_dns_tcp(url_str: &str) -> (f64, f64) {
    let Ok(parsed) = Url::parse(url_str) else {
        return (0.0, 0.0);
    };
    let Some(host) = parsed.host_str() else {
        return (0.0, 0.0);
    };
    let port = parsed.port_or_known_default().unwrap_or(443);

    let dns_start = Instant::now();
    let addr = match tokio::time::timeout(Duration::from_secs(4), lookup_host((host, port))).await {
        Ok(Ok(mut addrs)) => addrs.next(),
        _ => None,
    };
    let dns_ms = dns_start.elapsed().as_secs_f64() * 1000.0;

    let tcp_ms = if let Some(sock) = addr {
        let tcp_start = Instant::now();
        match tokio::time::timeout(Duration::from_secs(4), TcpStream::connect(sock)).await {
            Ok(Ok(_)) => tcp_start.elapsed().as_secs_f64() * 1000.0,
            _ => 0.0,
        }
    } else {
        0.0
    };

    (round1(dns_ms), round1(tcp_ms))
}

fn spawn_loaded_prober(
    client: Client,
    ping_url: String,
    stop: Arc<AtomicBool>,
    samples: Arc<parking_lot::Mutex<Vec<f64>>>,
) -> tokio::task::JoinHandle<()> {
    tokio::spawn(async move {
        while !stop.load(Ordering::Relaxed) {
            if let Some(rtt) = probe_once(&client, &ping_url).await {
                samples.lock().push(rtt);
            }
            tokio::time::sleep(Duration::from_millis(450)).await;
        }
    })
}

fn emit_progress(app: &AppHandle, evt: &SpeedProgressEvent) {
    let _ = app.emit(EVENT_NAME, evt);
}

#[allow(clippy::too_many_arguments)]
pub async fn run_speed_test(
    app: AppHandle,
    run_id: String,
    node: SpeedNode,
    streams: u8,
    bypass_proxy: bool,
    cancel: Arc<AtomicBool>,
) {
    // 放宽并发上限至 16 流，满足 2000M / 2.5G 超千兆宽带压测
    let streams = streams.clamp(1, 16);
    let mut evt = SpeedProgressEvent {
        run_id: run_id.clone(),
        stage: "ping".to_string(),
        progress: 2,
        current_mbps: 0.0,
        download_mbps: 0.0,
        upload_mbps: 0.0,
        ping_ms: 0.0,
        jitter_ms: 0.0,
        packet_loss: 0.0,
        dns_ms: 0.0,
        tls_ms: 0.0,
        ttfb_ms: 0.0,
        loaded_dl_ping_ms: 0.0,
        loaded_ul_ping_ms: 0.0,
        bufferbloat_grade: "-".to_string(),
        dl_point: None,
        ul_point: None,
        message: "正在初始化测速客户端并探测 DNS / TCP…".to_string(),
        done: false,
        error: None,
        record: None,
    };
    emit_progress(&app, &evt);

    let client = match build_client(bypass_proxy, 25) {
        Ok(c) => c,
        Err(err) => {
            evt.stage = "error".to_string();
            evt.done = true;
            evt.error = Some(err.clone());
            evt.message = err;
            emit_progress(&app, &evt);
            return;
        }
    };

    let meta_task = tokio::spawn(fetch_network_meta(bypass_proxy));

    // ============ 阶段 1/4：DNS / TCP / TLS / Ping / Jitter ============
    let (dns_ms, tcp_ms) = measure_dns_tcp(&node.ping_url).await;
    evt.dns_ms = dns_ms;

    let mut rtts = Vec::new();
    let mut fails = 0usize;
    let mut first_cold_ms = 0.0;

    for i in 0..PING_SAMPLES {
        if cancel.load(Ordering::Relaxed) {
            evt.stage = "cancelled".to_string();
            evt.done = true;
            evt.message = "测速已取消".to_string();
            emit_progress(&app, &evt);
            return;
        }
        match probe_once(&client, &node.ping_url).await {
            Some(ms) => {
                if i == 0 {
                    first_cold_ms = ms;
                } else {
                    rtts.push(ms);
                }
            }
            None => fails += 1,
        }
        evt.progress = 4 + ((i + 1) as u8 * 10) / (PING_SAMPLES as u8);
        evt.message = format!(
            "阶段 1/4 · 探测空闲延迟与抖动 ({}/{PING_SAMPLES})…",
            i + 1
        );
        if !rtts.is_empty() {
            evt.ping_ms = round1(median(rtts.clone()));
            evt.jitter_ms = round1(compute_jitter(&rtts));
        } else if first_cold_ms > 0.0 {
            evt.ping_ms = round1(first_cold_ms);
        }
        emit_progress(&app, &evt);
    }

    if rtts.is_empty() && first_cold_ms > 0.0 {
        rtts.push(first_cold_ms);
    }

    if rtts.is_empty() {
        evt.stage = "error".to_string();
        evt.done = true;
        evt.error =
            Some("节点无法连接或延迟探测全部超时，请切换节点或检查网络/代理".to_string());
        evt.message = evt.error.clone().unwrap_or_default();
        emit_progress(&app, &evt);
        return;
    }

    let idle_ping = round1(median(rtts.clone()));
    let jitter = round1(compute_jitter(&rtts));
    let loss = round1((fails as f64 / PING_SAMPLES as f64) * 100.0);
    let tls_ms = if node.ping_url.starts_with("https://") {
        round1((first_cold_ms - dns_ms - tcp_ms - idle_ping).max(0.0))
    } else {
        0.0
    };

    evt.ping_ms = idle_ping;
    evt.jitter_ms = jitter;
    evt.packet_loss = loss;
    evt.tls_ms = tls_ms;
    evt.ttfb_ms = idle_ping;

    // ============ 阶段 2/4：多源/多流下行吞吐压测 ============
    let dl_pool: Vec<String> = if !node.download_urls.is_empty() {
        node.download_urls.clone()
    } else {
        vec![node.download_url.clone()]
    };
    let is_multi_source = dl_pool.len() > 1;

    evt.stage = "download".to_string();
    evt.message = if is_multi_source {
        format!(
            "阶段 2/4 · 国内多源聚合下行压测 ({} 源 × {streams} 流)…",
            dl_pool.len()
        )
    } else {
        format!("阶段 2/4 · 下行压测中 ({streams} 流并发)…")
    };
    emit_progress(&app, &evt);

    let dl_bytes = Arc::new(AtomicU64::new(0));
    let dl_stop = Arc::new(AtomicBool::new(false));
    let dl_ping_samples = Arc::new(parking_lot::Mutex::new(Vec::<f64>::new()));

    let mut dl_handles = Vec::new();
    for worker_idx in 0..streams {
        let client_c = client.clone();
        let url_c = dl_pool[(worker_idx as usize) % dl_pool.len()].clone();
        let is_iso_mirror = url_c.ends_with(".iso") || url_c.ends_with(".bin");
        let counter = dl_bytes.clone();
        let stop = dl_stop.clone();
        let cancel_c = cancel.clone();

        dl_handles.push(tokio::spawn(async move {
            let mut seq = 0u64;
            while !stop.load(Ordering::Relaxed) && !cancel_c.load(Ordering::Relaxed) {
                seq += 1;
                let req = if is_iso_mirror {
                    // 使用 HTTP Range 分段读取，命中 CDN 边缘缓存且避免重复拉同一偏移
                    let start = ((worker_idx as u64) * 32 * 1024 * 1024
                        + seq.saturating_sub(1) * RANGE_CHUNK_BYTES)
                        % (2 * 1024 * 1024 * 1024);
                    let end = start + RANGE_CHUNK_BYTES - 1;
                    client_c
                        .get(&url_c)
                        .header(header::RANGE, format!("bytes={start}-{end}"))
                } else {
                    let sep = if url_c.contains('?') { '&' } else { '?' };
                    client_c.get(format!("{url_c}{sep}_w={worker_idx}_{seq}"))
                };

                let Ok(resp) = req.send().await else {
                    tokio::time::sleep(Duration::from_millis(80)).await;
                    continue;
                };
                if !resp.status().is_success() {
                    tokio::time::sleep(Duration::from_millis(120)).await;
                    continue;
                }
                let mut stream = resp.bytes_stream();
                while let Some(chunk) = stream.next().await {
                    if stop.load(Ordering::Relaxed) || cancel_c.load(Ordering::Relaxed) {
                        break;
                    }
                    match chunk {
                        Ok(b) => {
                            counter.fetch_add(b.len() as u64, Ordering::Relaxed);
                        }
                        Err(_) => break,
                    }
                }
            }
        }));
    }

    let dl_prober = spawn_loaded_prober(
        client.clone(),
        node.ping_url.clone(),
        dl_stop.clone(),
        dl_ping_samples.clone(),
    );

    let dl_start = Instant::now();
    let mut prev_bytes = 0u64;
    let mut prev_t = dl_start;
    let mut steady_start_bytes = 0u64;
    let mut steady_started = false;
    let mut dl_series = Vec::<f64>::new();
    let mut dl_avg_mbps: f64;
    let mut dl_ema = 0.0;

    loop {
        tokio::time::sleep(Duration::from_millis(TICK_MS)).await;
        if cancel.load(Ordering::Relaxed) {
            dl_stop.store(true, Ordering::Relaxed);
            for h in dl_handles {
                h.abort();
            }
            dl_prober.abort();
            evt.stage = "cancelled".to_string();
            evt.done = true;
            evt.message = "测速已取消".to_string();
            emit_progress(&app, &evt);
            return;
        }

        let now = Instant::now();
        let elapsed = now.duration_since(dl_start).as_secs_f64();
        let total = dl_bytes.load(Ordering::Relaxed);
        let dt = now.duration_since(prev_t).as_secs_f64().max(0.01);
        let raw_mbps = ((total.saturating_sub(prev_bytes) as f64) * 8.0) / (dt * 1_000_000.0);
        prev_bytes = total;
        prev_t = now;

        // 轻度指数平滑（EMA），让瞬时波形顺滑同时不丢失稳态平均精度
        dl_ema = if dl_series.is_empty() {
            raw_mbps
        } else {
            dl_ema * 0.55 + raw_mbps * 0.45
        };

        if elapsed >= DL_WARMUP_SECS && !steady_started {
            steady_started = true;
            steady_start_bytes = total;
        }

        if steady_started {
            let steady_dt = (elapsed - DL_WARMUP_SECS).max(0.1);
            dl_avg_mbps = ((total.saturating_sub(steady_start_bytes) as f64) * 8.0)
                / (steady_dt * 1_000_000.0);
        } else {
            dl_avg_mbps = dl_ema;
        }

        let pt = round1(dl_ema);
        dl_series.push(pt);
        evt.dl_point = Some(pt);
        evt.ul_point = None;
        evt.current_mbps = pt;
        evt.download_mbps = round1(dl_avg_mbps);
        let ratio = (elapsed / DL_TOTAL_SECS).clamp(0.0, 1.0);
        let dl_span = if node.supports_upload { 42.0 } else { 78.0 };
        evt.progress = (14.0 + ratio * dl_span).round() as u8;
        emit_progress(&app, &evt);

        if elapsed >= DL_TOTAL_SECS {
            break;
        }
    }

    dl_stop.store(true, Ordering::Relaxed);
    for h in dl_handles {
        h.abort();
    }
    dl_prober.abort();

    let loaded_dl_ping = {
        let vals = dl_ping_samples.lock().clone();
        if vals.is_empty() {
            idle_ping
        } else {
            round1(median(vals))
        }
    };
    evt.loaded_dl_ping_ms = loaded_dl_ping;
    evt.download_mbps = round1(dl_avg_mbps);

    // ============ 阶段 3/4：多线程上行吞吐压测（平滑窗口） ============
    let mut ul_series = Vec::<f64>::new();
    let mut ul_avg_mbps = 0.0;
    let mut loaded_ul_ping = 0.0;

    if node.supports_upload {
        if let Some(ref upload_url) = node.upload_url {
            evt.stage = "upload".to_string();
            evt.dl_point = None;
            evt.current_mbps = 0.0;
            evt.message = format!("阶段 3/4 · 上行压测中 ({streams} 流并发)…");
            emit_progress(&app, &evt);

            let ul_bytes = Arc::new(AtomicU64::new(0));
            let ul_stop = Arc::new(AtomicBool::new(false));
            let ul_ping_samples = Arc::new(parking_lot::Mutex::new(Vec::<f64>::new()));

            let payload_block: Arc<Vec<u8>> = Arc::new(
                (0..UPLOAD_CHUNK_BYTES)
                    .map(|i| ((i.wrapping_mul(31).wrapping_add(17)) & 0xFF) as u8)
                    .collect(),
            );

            let mut ul_handles = Vec::new();
            for _ in 0..streams {
                let client_c = client.clone();
                let url_c = upload_url.clone();
                let counter = ul_bytes.clone();
                let stop = ul_stop.clone();
                let cancel_c = cancel.clone();
                let block = payload_block.clone();
                ul_handles.push(tokio::spawn(async move {
                    while !stop.load(Ordering::Relaxed) && !cancel_c.load(Ordering::Relaxed) {
                        let sent_in_req = Arc::new(AtomicU64::new(0));
                        let s_req = sent_in_req.clone();
                        let s_inner = stop.clone();
                        let can_inner = cancel_c.clone();
                        let blk = block.clone();
                        let body_stream = stream::unfold(0usize, move |idx| {
                            let req_c = s_req.clone();
                            let s = s_inner.clone();
                            let can = can_inner.clone();
                            let b = blk.clone();
                            async move {
                                if idx >= UPLOAD_CHUNKS_PER_REQ
                                    || s.load(Ordering::Relaxed)
                                    || can.load(Ordering::Relaxed)
                                {
                                    return None;
                                }
                                req_c.fetch_add(b.len() as u64, Ordering::Relaxed);
                                Some((Ok::<Vec<u8>, std::io::Error>((*b).clone()), idx + 1))
                            }
                        });

                        // 仅在 HTTP POST 真正被对端接收完成后入账，彻底消除本地缓冲区造成的锯齿尖峰
                        match client_c
                            .post(&url_c)
                            .header(header::CONTENT_TYPE, "application/octet-stream")
                            .body(reqwest::Body::wrap_stream(body_stream))
                            .send()
                            .await
                        {
                            Ok(resp) if resp.status().is_success() => {
                                counter.fetch_add(
                                    sent_in_req.load(Ordering::Relaxed),
                                    Ordering::Relaxed,
                                );
                            }
                            _ => {
                                tokio::time::sleep(Duration::from_millis(80)).await;
                            }
                        }
                    }
                }));
            }

            let ul_prober = spawn_loaded_prober(
                client.clone(),
                node.ping_url.clone(),
                ul_stop.clone(),
                ul_ping_samples.clone(),
            );

            let ul_start = Instant::now();
            let mut ul_ema = 0.0;
            // 用更宽的滑动窗口（最近 1.2s）平滑离散完成事件
            let mut history_samples: std::collections::VecDeque<(Instant, u64)> =
                std::collections::VecDeque::new();
            history_samples.push_back((ul_start, 0));

            loop {
                tokio::time::sleep(Duration::from_millis(TICK_MS)).await;
                if cancel.load(Ordering::Relaxed) {
                    ul_stop.store(true, Ordering::Relaxed);
                    for h in ul_handles {
                        h.abort();
                    }
                    ul_prober.abort();
                    evt.stage = "cancelled".to_string();
                    evt.done = true;
                    evt.message = "测速已取消".to_string();
                    emit_progress(&app, &evt);
                    return;
                }

                let now = Instant::now();
                let elapsed = now.duration_since(ul_start).as_secs_f64();
                let total = ul_bytes.load(Ordering::Relaxed);
                history_samples.push_back((now, total));
                while history_samples.len() > 1 {
                    if let Some((old_t, _)) = history_samples.front() {
                        if now.duration_since(*old_t).as_secs_f64() > 1.4 {
                            history_samples.pop_front();
                            continue;
                        }
                    }
                    break;
                }

                let (win_t, win_b) = history_samples.front().copied().unwrap_or((ul_start, 0));
                let win_dt = now.duration_since(win_t).as_secs_f64().max(0.15);
                let win_mbps = ((total.saturating_sub(win_b) as f64) * 8.0) / (win_dt * 1_000_000.0);

                ul_ema = if ul_series.is_empty() {
                    win_mbps
                } else {
                    ul_ema * 0.6 + win_mbps * 0.4
                };

                ul_avg_mbps = if elapsed > UL_WARMUP_SECS {
                    ((total as f64) * 8.0) / (elapsed * 1_000_000.0)
                } else {
                    ul_ema
                };

                let pt = round1(ul_ema);
                ul_series.push(pt);
                evt.ul_point = Some(pt);
                evt.current_mbps = pt;
                evt.upload_mbps = round1(ul_avg_mbps);
                let ratio = (elapsed / UL_TOTAL_SECS).clamp(0.0, 1.0);
                evt.progress = (56.0 + ratio * 36.0).round() as u8;
                emit_progress(&app, &evt);

                if elapsed >= UL_TOTAL_SECS {
                    break;
                }
            }

            ul_stop.store(true, Ordering::Relaxed);
            for h in ul_handles {
                h.abort();
            }
            ul_prober.abort();

            loaded_ul_ping = {
                let vals = ul_ping_samples.lock().clone();
                if vals.is_empty() {
                    idle_ping
                } else {
                    round1(median(vals))
                }
            };
        }
    }

    // ============ 阶段 4/4：汇总 Bufferbloat 并持久化 ============
    evt.stage = "bloat".to_string();
    evt.progress = 96;
    evt.dl_point = None;
    evt.ul_point = None;
    evt.loaded_ul_ping_ms = loaded_ul_ping;
    evt.bufferbloat_grade = compute_grade(idle_ping, loaded_dl_ping, loaded_ul_ping);
    evt.message = "阶段 4/4 · 正在汇总 Bufferbloat 评级并保存记录…".to_string();
    emit_progress(&app, &evt);

    let meta = meta_task.await.unwrap_or_default();

    let record = HistoryRecord {
        id: uuid::Uuid::new_v4().to_string(),
        timestamp: Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
        node_id: node.id,
        node_name: node.name,
        download_mbps: round1(dl_avg_mbps),
        upload_mbps: round1(ul_avg_mbps),
        ping_ms: idle_ping,
        jitter_ms: jitter,
        packet_loss: loss,
        dns_ms,
        tls_ms,
        ttfb_ms: idle_ping,
        loaded_dl_ping_ms: loaded_dl_ping,
        loaded_ul_ping_ms: loaded_ul_ping,
        bufferbloat_grade: evt.bufferbloat_grade.clone(),
        streams,
        bypass_proxy,
        exit_ip: meta.exit_ip,
        isp: meta.isp,
        colo: meta.colo,
        pinned: false,
        dl_series,
        ul_series,
    };

    let _ = storage::append_history(record.clone());

    evt.stage = "done".to_string();
    evt.progress = 100;
    evt.current_mbps = record.download_mbps;
    evt.done = true;
    evt.record = Some(record);
    evt.message = format!(
        "测速完成 · Bufferbloat 评级 {}",
        evt.bufferbloat_grade
    );
    emit_progress(&app, &evt);
}
