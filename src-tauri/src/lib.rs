mod ai;
mod bilibili;
mod storage;
mod tray;
mod vault;
use tauri::{AppHandle, Manager};

#[tauri::command]
async fn confirm_archive_change(message: String) -> bool {
    rfd::AsyncMessageDialog::new()
        .set_title("RHINE OPTICS · 档案管理")
        .set_description(message)
        .set_level(rfd::MessageLevel::Warning)
        .set_buttons(rfd::MessageButtons::OkCancel)
        .show()
        .await
        == rfd::MessageDialogResult::Ok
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
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main"
                    && window.try_state::<tray::Tray>().is_some()
                    && window.hide().is_ok()
                {
                    api.prevent_close();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            confirm_archive_change,
            vault::album_load,
            vault::album_save,
            vault::vault_store,
            vault::vault_read,
            tray::tray_ready,
            tray::tray_status,
            tray::copy_text,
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
        .build(tauri::generate_context!())
        .expect("error while building Rhine Optics Archive")
        .run(|_app, _event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = _event {
                tray::show(_app);
            }
        });
}
