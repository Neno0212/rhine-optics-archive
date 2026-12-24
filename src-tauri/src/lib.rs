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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            album_load,
            album_save,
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
