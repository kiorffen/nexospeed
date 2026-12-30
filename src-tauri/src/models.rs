use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeedNode {
    pub id: String,
    pub name: String,
    pub region: String,
    /// 分类：domestic | global | custom
    #[serde(default = "default_category")]
    pub category: String,
    pub download_url: String,
    /// 多源聚合下载 URL（非空时并行轮询各源，用于压满 2000M+ 宽带）
    #[serde(default)]
    pub download_urls: Vec<String>,
    pub upload_url: Option<String>,
    pub ping_url: String,
    pub is_builtin: bool,
    pub supports_upload: bool,
    pub notes: String,
}

fn default_category() -> String {
    "custom".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub theme_id: String,
    pub unit: String,
    pub streams: u8,
    pub bypass_proxy: bool,
    pub selected_node_id: String,
    pub drawer_open: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme_id: "slate-teal".to_string(),
            unit: "Mbps".to_string(),
            streams: 8,
            bypass_proxy: false,
            selected_node_id: "cn-multi".to_string(),
            drawer_open: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkMeta {
    pub exit_ip: String,
    pub isp: String,
    pub colo: String,
    pub country: String,
    pub domestic_ip: Option<String>,
    pub domestic_info: Option<String>,
    pub split_proxy_detected: bool,
    pub proxy_suspected: bool,
    pub proxy_env_hint: Option<String>,
}

impl Default for NetworkMeta {
    fn default() -> Self {
        Self {
            exit_ip: "未探测".to_string(),
            isp: "未知运营商".to_string(),
            colo: "-".to_string(),
            country: "-".to_string(),
            domestic_ip: None,
            domestic_info: None,
            split_proxy_detected: false,
            proxy_suspected: false,
            proxy_env_hint: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryRecord {
    pub id: String,
    pub timestamp: String,
    pub node_id: String,
    pub node_name: String,
    pub download_mbps: f64,
    pub upload_mbps: f64,
    pub ping_ms: f64,
    pub jitter_ms: f64,
    pub packet_loss: f64,
    pub dns_ms: f64,
    pub tls_ms: f64,
    pub ttfb_ms: f64,
    pub loaded_dl_ping_ms: f64,
    pub loaded_ul_ping_ms: f64,
    pub bufferbloat_grade: String,
    pub streams: u8,
    pub bypass_proxy: bool,
    pub exit_ip: String,
    pub isp: String,
    pub colo: String,
    pub pinned: bool,
    pub dl_series: Vec<f64>,
    pub ul_series: Vec<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BootstrapState {
    pub settings: AppSettings,
    pub nodes: Vec<SpeedNode>,
    pub history: Vec<HistoryRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeedTestRequest {
    pub node_id: String,
    pub streams: u8,
    pub bypass_proxy: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeedProgressEvent {
    pub run_id: String,
    /// idle | ping | download | upload | bloat | done | cancelled | error
    pub stage: String,
    pub progress: u8,
    pub current_mbps: f64,
    pub download_mbps: f64,
    pub upload_mbps: f64,
    pub ping_ms: f64,
    pub jitter_ms: f64,
    pub packet_loss: f64,
    pub dns_ms: f64,
    pub tls_ms: f64,
    pub ttfb_ms: f64,
    pub loaded_dl_ping_ms: f64,
    pub loaded_ul_ping_ms: f64,
    pub bufferbloat_grade: String,
    pub dl_point: Option<f64>,
    pub ul_point: Option<f64>,
    pub message: String,
    pub done: bool,
    pub error: Option<String>,
    pub record: Option<HistoryRecord>,
}
