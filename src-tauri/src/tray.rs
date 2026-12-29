use arboard::Clipboard;
use base64::{engine::general_purpose::STANDARD, Engine};
use image::{codecs::png::PngEncoder, ImageEncoder};
use serde::Serialize;
use tauri::{
    menu::{CheckMenuItem, MenuBuilder, MenuItem},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Manager, Wry,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

use std::sync::atomic::{AtomicBool, Ordering};

struct Tray {
    status: MenuItem<Wry>,
    hotkey: CheckMenuItem<Wry>,
    visible: AtomicBool,
}

pub fn visible(app: &AppHandle) -> bool {
    app.try_state::<Tray>()
        .is_some_and(|s| s.visible.load(Ordering::Acquire))
}

#[derive(Clone, Serialize)]
struct Incoming {
    name: String,
    mime: String,
    data: String,
}

fn status(app: &AppHandle, message: &str) {
    if let Some(tray) = app.try_state::<Tray>() {
        let _ = tray
            .status
            .set_text(message.chars().take(64).collect::<String>());
    }
}

#[tauri::command]
pub fn tray_status(app: AppHandle, message: String) {
    status(&app, &message);
}

#[tauri::command]
pub fn copy_text(text: String) -> Result<(), String> {
    Clipboard::new()
        .and_then(|mut c| c.set_text(text))
        .map_err(|e| e.to_string())
}

fn send(app: &AppHandle, files: Vec<Incoming>) {
    if files.is_empty() {
        return;
    }
    status(app, "正在归档…");
    if app.emit_to("main", "rhine-import", files).is_err() {
        status(app, "无法连接档案库");
    }
}

fn paste(app: AppHandle) {
    tauri::async_runtime::spawn_blocking(move || {
        let Ok(img) = Clipboard::new().and_then(|mut c| c.get_image()) else {
            status(&app, "剪贴板中没有可用图片");
            return;
        };
        let mut png = Vec::new();
        if PngEncoder::new(&mut png)
            .write_image(
                &img.bytes,
                img.width as u32,
                img.height as u32,
                image::ExtendedColorType::Rgba8,
            )
            .is_err()
        {
            status(&app, "剪贴板图片编码失败");
            return;
        }
        send(
            &app,
            vec![Incoming {
                name: chrono::Local::now()
                    .format("Clipboard-%Y%m%d-%H%M%S.png")
                    .to_string(),
                mime: "image/png".into(),
                data: STANDARD.encode(png),
            }],
        );
    });
}

fn pick(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let Some(files) = rfd::AsyncFileDialog::new()
            .set_title("RHINE OPTICS · 选择归档影像")
            .add_filter("图像", &["png", "jpg", "jpeg", "webp", "gif"])
            .pick_files()
            .await
        else {
            return;
        };
        let mut batch = Vec::new();
        for f in files {
            let Ok(bytes) = std::fs::read(f.path()) else {
                status(&app, "无法读取所选文件");
                return;
            };
            let Ok(fmt) = image::guess_format(&bytes) else {
                status(&app, "无法识别图像格式");
                return;
            };
            batch.push(Incoming {
                name: f.file_name(),
                mime: fmt.to_mime_type().into(),
                data: STANDARD.encode(bytes),
            });
        }
        send(&app, batch);
    });
}

pub fn show(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

#[tauri::command]
pub async fn tray_ready(
    app: AppHandle,
    linked: bool,
    enabled: bool,
    mark: Option<Vec<u8>>,
) -> Result<(), String> {
    if let Some(state) = app.try_state::<Tray>() {
        let tray = app.tray_by_id("archive").ok_or("托盘不可用")?;
        if !enabled && state.hotkey.is_checked().map_err(|e| e.to_string())? {
            app.global_shortcut()
                .unregister("Super+Shift+KeyU")
                .map_err(|e| e.to_string())?;
            state.hotkey.set_checked(false).map_err(|e| e.to_string())?;
        }
        tray.set_visible(enabled).map_err(|e| e.to_string())?;
        state.visible.store(enabled, Ordering::Release);
        return Ok(());
    }
    if !enabled {
        return Ok(());
    }
    if cfg!(target_os = "macos") && mark.as_ref().map(Vec::len) != Some(48 * 36 * 4) {
        return Err("无效的菜单栏图标".to_string());
    }
    install(&app, linked, mark).map_err(|e| e.to_string())
}

fn install(app: &AppHandle, linked: bool, _mark: Option<Vec<u8>>) -> tauri::Result<()> {
    let line = MenuItem::new(
        app,
        if linked {
            "B 站图床已连接"
        } else {
            "仅归档至本机"
        },
        false,
        None::<&str>,
    )?;
    let hotkey = CheckMenuItem::with_id(
        app,
        "hotkey",
        if cfg!(target_os = "macos") {
            "启用全局快捷键  ⌘⇧U"
        } else {
            "启用全局快捷键  Ctrl+Shift+U"
        },
        true,
        false,
        None::<&str>,
    )?;
    let menu = MenuBuilder::new(app)
        .text("open", "打开档案库")
        .item(&line)
        .separator()
        .text("paste", "上传剪贴板图片")
        .text("files", "选择图片上传…")
        .item(&hotkey)
        .separator()
        .text("quit", "退出 Rhine Optics")
        .build()?;
    let builder = TrayIconBuilder::with_id("archive")
        .menu(&menu)
        .tooltip("Rhine Optics Archive");
    #[cfg(target_os = "macos")]
    let builder = builder.icon_templated(tauri::image::Image::new_owned(_mark.unwrap(), 48, 36));
    #[cfg(not(target_os = "macos"))]
    let builder = builder.icon(app.default_window_icon().unwrap().clone());
    let toggle = hotkey.clone();
    builder
        .on_menu_event(move |app, e| match e.id.as_ref() {
            "open" => show(app),
            "paste" => paste(app.clone()),
            "files" => pick(app.clone()),
            "hotkey" => {
                let keys = if cfg!(target_os = "macos") {
                    "Super+Shift+KeyU"
                } else {
                    "Control+Shift+KeyU"
                };
                let enabled = hotkey.is_checked().unwrap_or(false);
                let result = if enabled {
                    app.global_shortcut().on_shortcut(keys, |app, _, event| {
                        if event.state == ShortcutState::Pressed {
                            paste(app.clone())
                        }
                    })
                } else {
                    app.global_shortcut().unregister(keys)
                };
                if result.is_err() {
                    let _ = hotkey.set_checked(!enabled);
                    status(app, "快捷键设置失败，请检查按键冲突");
                }
            }
            "quit" => app.exit(0),
            _ => (),
        })
        .build(app)?;
    app.manage(Tray {
        status: line,
        hotkey: toggle,
        visible: AtomicBool::new(true),
    });
    Ok(())
}
