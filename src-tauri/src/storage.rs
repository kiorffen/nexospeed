use crate::models::{AppSettings, HistoryRecord, SpeedNode};
use serde::{de::DeserializeOwned, Serialize};
use std::fs;
use std::path::PathBuf;
use url::Url;

const MAX_HISTORY_RECORDS: usize = 200;

fn data_dir() -> Result<PathBuf, String> {
    let base = dirs::data_local_dir()
        .or_else(dirs::home_dir)
        .ok_or_else(|| "无法定位本地应用数据目录".to_string())?;
    let dir = base.join("nexospeed");
    if !dir.exists() {
        fs::create_dir_all(&dir).map_err(|e| format!("创建数据目录失败: {e}"))?;
    }
    Ok(dir)
}

fn read_json<T: DeserializeOwned>(filename: &str) -> Option<T> {
    let path = data_dir().ok()?.join(filename);
    let raw = fs::read_to_string(path).ok()?;
    serde_json::from_str(&raw).ok()
}

fn write_json<T: Serialize>(filename: &str, value: &T) -> Result<(), String> {
    let path = data_dir()?.join(filename);
    let json = serde_json::to_string_pretty(value).map_err(|e| format!("序列化失败: {e}"))?;
    fs::write(path, json).map_err(|e| format!("写入 {filename} 失败: {e}"))
}

pub fn builtin_nodes() -> Vec<SpeedNode> {
    let huawei_iso =
        "https://mirrors.huaweicloud.com/ubuntu-releases/24.04/ubuntu-24.04.4-desktop-amd64.iso"
            .to_string();
    let sjtu_iso =
        "https://mirror.sjtu.edu.cn/ubuntu-releases/24.04/ubuntu-24.04.4-desktop-amd64.iso"
            .to_string();
    let tuna_iso =
        "https://mirrors.tuna.tsinghua.edu.cn/ubuntu-releases/24.04/ubuntu-24.04.4-desktop-amd64.iso"
            .to_string();

    vec![
        SpeedNode {
            id: "cn-multi".to_string(),
            name: "国内多源聚合".to_string(),
            region: "CN".to_string(),
            category: "domestic".to_string(),
            download_url: huawei_iso.clone(),
            download_urls: vec![huawei_iso.clone(), sjtu_iso.clone(), tuna_iso.clone()],
            upload_url: None,
            ping_url: "https://mirror.sjtu.edu.cn/".to_string(),
            is_builtin: true,
            supports_upload: false,
            notes: "并行压测华为云 + 上海交大 SJTU + 清华 TUNA，直测国内宽带极限下行".to_string(),
        },
        SpeedNode {
            id: "cn-huawei".to_string(),
            name: "华为云镜像（国内直连）".to_string(),
            region: "CN".to_string(),
            category: "domestic".to_string(),
            download_url: huawei_iso,
            download_urls: vec![],
            upload_url: None,
            ping_url: "https://mirrors.huaweicloud.com/favicon.ico".to_string(),
            is_builtin: true,
            supports_upload: false,
            notes: "国内高带宽 CDN 镜像（仅下行，建议搭配 8/16 流并发）".to_string(),
        },
        SpeedNode {
            id: "cn-sjtu".to_string(),
            name: "上海交大 SJTU（华东）".to_string(),
            region: "CN".to_string(),
            category: "domestic".to_string(),
            download_url: sjtu_iso,
            download_urls: vec![],
            upload_url: None,
            ping_url: "https://mirror.sjtu.edu.cn/".to_string(),
            is_builtin: true,
            supports_upload: false,
            notes: "上海教育网/骨干网高质量镜像（仅下行，适合华东地区）".to_string(),
        },
        SpeedNode {
            id: "cn-tuna".to_string(),
            name: "清华大学 TUNA（华北）".to_string(),
            region: "CN".to_string(),
            category: "domestic".to_string(),
            download_url: tuna_iso,
            download_urls: vec![],
            upload_url: None,
            ping_url: "https://mirrors.tuna.tsinghua.edu.cn/".to_string(),
            is_builtin: true,
            supports_upload: false,
            notes: "国内高口碑开源镜像站（仅下行，支持 IPv4/IPv6 双栈）".to_string(),
        },
        SpeedNode {
            id: "cf-auto".to_string(),
            name: "Cloudflare 跨境测速（双向）".to_string(),
            region: "海外".to_string(),
            category: "global".to_string(),
            download_url: "https://speed.cloudflare.com/__down?bytes=50000000".to_string(),
            download_urls: vec![],
            upload_url: Some("https://speed.cloudflare.com/__up".to_string()),
            ping_url: "https://speed.cloudflare.com/__down?bytes=0".to_string(),
            is_builtin: true,
            supports_upload: true,
            notes: "海外 Anycast 节点：用于测跨境/代理链路上下行（非国内宽带签约速率）".to_string(),
        },
        SpeedNode {
            id: "apple-cdn".to_string(),
            name: "Apple CDN（全球下行）".to_string(),
            region: "海外".to_string(),
            category: "global".to_string(),
            download_url: "https://mensura.cdn-apple.com/api/v1/gm/large".to_string(),
            download_urls: vec![],
            upload_url: None,
            ping_url: "https://mensura.cdn-apple.com/api/v1/gm/small".to_string(),
            is_builtin: true,
            supports_upload: false,
            notes: "macOS networkQuality 同款端点（仅下行）".to_string(),
        },
    ]
}

pub fn load_settings() -> AppSettings {
    read_json("settings.json").unwrap_or_default()
}

pub fn save_settings(settings: &AppSettings) -> Result<(), String> {
    write_json("settings.json", settings)
}

pub fn load_custom_nodes() -> Vec<SpeedNode> {
    read_json("nodes.json").unwrap_or_default()
}

pub fn all_nodes() -> Vec<SpeedNode> {
    let mut nodes = builtin_nodes();
    nodes.extend(load_custom_nodes());
    nodes
}

fn validate_http_url(raw: &str, label: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    let parsed = Url::parse(trimmed).map_err(|_| format!("{label} 不是合法 URL"))?;
    match parsed.scheme() {
        "http" | "https" => Ok(trimmed.to_string()),
        _ => Err(format!("{label} 仅支持 http/https 协议")),
    }
}

pub fn save_custom_node(mut node: SpeedNode) -> Result<Vec<SpeedNode>, String> {
    if node.name.trim().is_empty() {
        return Err("节点名称不能为空".to_string());
    }
    node.name = node.name.trim().to_string();
    node.region = if node.region.trim().is_empty() {
        "Custom".to_string()
    } else {
        node.region.trim().to_string()
    };
    node.download_url = validate_http_url(&node.download_url, "下行测速地址")?;
    node.ping_url = if node.ping_url.trim().is_empty() {
        node.download_url.clone()
    } else {
        validate_http_url(&node.ping_url, "延迟探测地址")?
    };
    node.upload_url = match node.upload_url {
        Some(ref u) if !u.trim().is_empty() => Some(validate_http_url(u, "上行测速地址")?),
        _ => None,
    };
    node.supports_upload = node.upload_url.is_some();
    node.is_builtin = false;
    if node.id.trim().is_empty() {
        node.id = format!("custom-{}", uuid::Uuid::new_v4().simple());
    }

    let mut custom = load_custom_nodes();
    if let Some(existing) = custom.iter_mut().find(|n| n.id == node.id) {
        *existing = node;
    } else {
        custom.push(node);
    }
    write_json("nodes.json", &custom)?;
    Ok(all_nodes())
}

pub fn delete_custom_node(node_id: &str) -> Result<Vec<SpeedNode>, String> {
    let mut custom = load_custom_nodes();
    custom.retain(|n| n.id != node_id);
    write_json("nodes.json", &custom)?;
    Ok(all_nodes())
}

pub fn load_history() -> Vec<HistoryRecord> {
    let mut items: Vec<HistoryRecord> = read_json("history.json").unwrap_or_default();
    sort_history(&mut items);
    items
}

fn sort_history(items: &mut [HistoryRecord]) {
    items.sort_by(|a, b| {
        b.pinned
            .cmp(&a.pinned)
            .then_with(|| b.timestamp.cmp(&a.timestamp))
    });
}

pub fn append_history(record: HistoryRecord) -> Result<Vec<HistoryRecord>, String> {
    let mut items = load_history();
    items.insert(0, record);
    sort_history(&mut items);
    if items.len() > MAX_HISTORY_RECORDS {
        items.truncate(MAX_HISTORY_RECORDS);
    }
    write_json("history.json", &items)?;
    Ok(items)
}

pub fn toggle_pin_history(id: &str) -> Result<Vec<HistoryRecord>, String> {
    let mut items = load_history();
    if let Some(item) = items.iter_mut().find(|h| h.id == id) {
        item.pinned = !item.pinned;
    }
    sort_history(&mut items);
    write_json("history.json", &items)?;
    Ok(items)
}

pub fn delete_history(id: &str) -> Result<Vec<HistoryRecord>, String> {
    let mut items = load_history();
    items.retain(|h| h.id != id);
    write_json("history.json", &items)?;
    Ok(items)
}

pub fn clear_history() -> Result<Vec<HistoryRecord>, String> {
    let items: Vec<HistoryRecord> = Vec::new();
    write_json("history.json", &items)?;
    Ok(items)
}
