mod ai;
mod bilibili;
mod storage;

use tauri::AppHandle;

#[tauri::command]
fn album_load(app: AppHandle) -> Result<serde_json::Value, String> {
    storage::load_album_json(&app)
}

#[tauri::command]
fn album_save(app: AppHandle, records: serde_json::Value) -> Result<(), String> {
    storage::save_album_json(&app, &records)
}

#[tauri::command]
fn open_data_dir(app: AppHandle) -> Result<String, String> {
    storage::open_data_dir(&app)
}

#[tauri::command]
fn cache_delete_images(app: AppHandle, urls: Vec<String>) -> usize {
    storage::cache_delete_images(&app, &urls)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            album_load,
            album_save,
            open_data_dir,
            cache_delete_images,
            ai::ai_get_config,
            ai::ai_save_config,
            ai::ai_list_models,
            ai::ai_analyze_image,
            bilibili::bili_get_account,
            bilibili::bili_logout,
            bilibili::bili_save_cookie,
            bilibili::bili_qrcode_generate,
            bilibili::bili_qrcode_poll,
            bilibili::bili_upload_image,
            bilibili::proxy_fetch_image,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Rhine Optics Archive");
}
