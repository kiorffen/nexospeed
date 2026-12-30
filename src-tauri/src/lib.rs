mod engine;
mod models;
mod storage;

use models::{AppSettings, BootstrapState, HistoryRecord, NetworkMeta, SpeedNode, SpeedTestRequest};
use parking_lot::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, State};

struct ActiveTest {
    run_id: String,
    cancel: Arc<AtomicBool>,
}

#[derive(Default)]
pub struct AppState {
    active: Mutex<Option<ActiveTest>>,
}

#[tauri::command]
fn get_bootstrap_state() -> BootstrapState {
    BootstrapState {
        settings: storage::load_settings(),
        nodes: storage::all_nodes(),
        history: storage::load_history(),
    }
}

#[tauri::command]
fn save_settings(settings: AppSettings) -> Result<(), String> {
    storage::save_settings(&settings)
}

#[tauri::command]
fn save_custom_node(node: SpeedNode) -> Result<Vec<SpeedNode>, String> {
    storage::save_custom_node(node)
}

#[tauri::command]
fn delete_custom_node(node_id: String) -> Result<Vec<SpeedNode>, String> {
    storage::delete_custom_node(&node_id)
}

#[tauri::command]
async fn fetch_network_meta(bypass_proxy: bool) -> Result<NetworkMeta, String> {
    Ok(engine::fetch_network_meta(bypass_proxy).await)
}

#[tauri::command]
fn start_speed_test(
    app: AppHandle,
    state: State<'_, AppState>,
    req: SpeedTestRequest,
) -> Result<String, String> {
    let nodes = storage::all_nodes();
    let node = nodes
        .into_iter()
        .find(|n| n.id == req.node_id)
        .ok_or_else(|| "未找到指定的测速节点".to_string())?;

    let run_id = uuid::Uuid::new_v4().to_string();
    let cancel = Arc::new(AtomicBool::new(false));

    // 若存在上一轮运行中的测试，先幂等置位取消标记
    {
        let mut active = state.active.lock();
        if let Some(prev) = active.take() {
            prev.cancel.store(true, Ordering::Relaxed);
        }
        *active = Some(ActiveTest {
            run_id: run_id.clone(),
            cancel: cancel.clone(),
        });
    }

    let run_id_ret = run_id.clone();
    tauri::async_runtime::spawn(async move {
        engine::run_speed_test(app, run_id, node, req.streams, req.bypass_proxy, cancel).await;
    });

    Ok(run_id_ret)
}

#[tauri::command]
fn cancel_speed_test(state: State<'_, AppState>, run_id: Option<String>) {
    let mut active = state.active.lock();
    if let Some(cur) = active.as_ref() {
        let matched = match run_id {
            Some(ref id) => cur.run_id == *id,
            None => true,
        };
        if matched {
            cur.cancel.store(true, Ordering::Relaxed);
            *active = None;
        }
    }
}

#[tauri::command]
fn toggle_pin_history(id: String) -> Result<Vec<HistoryRecord>, String> {
    storage::toggle_pin_history(&id)
}

#[tauri::command]
fn delete_history(id: String) -> Result<Vec<HistoryRecord>, String> {
    storage::delete_history(&id)
}

#[tauri::command]
fn clear_history() -> Result<Vec<HistoryRecord>, String> {
    storage::clear_history()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            get_bootstrap_state,
            save_settings,
            save_custom_node,
            delete_custom_node,
            fetch_network_meta,
            start_speed_test,
            cancel_speed_test,
            toggle_pin_history,
            delete_history,
            clear_history,
        ])
        .run(tauri::generate_context!())
        .expect("启动 NexoSpeed 失败");
}
