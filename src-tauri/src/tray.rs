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

pub struct Tray(MenuItem<Wry>);

#[derive(Clone, Serialize)]
struct Incoming {
    name: String,
    mime: String,
    data: String,
}

fn status(app: &AppHandle, message: &str) {
    if let Some(tray) = app.try_state::<Tray>() {
        let _ = tray
            .0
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

// A template optical reticle inherits the system menu bar tint.
#[cfg(target_os = "macos")]
fn lens() -> tauri::image::Image<'static> {
    let mut rgba = vec![0; 36 * 36 * 4];
    for y in 0..36 {
        for x in 0..36 {
            let dx = x as f32 - 17.5;
            let dy = y as f32 - 17.5;
            let r = dx.hypot(dy);
            if (r - 13.).abs() < 1.45 || r < 4.8 || (r > 9. && dx.abs().min(dy.abs()) < 1.2) {
                rgba[(y * 36 + x) * 4 + 3] = 255;
            }
        }
    }
    tauri::image::Image::new_owned(rgba, 36, 36)
}

#[tauri::command]
pub async fn tray_ready(app: AppHandle, linked: bool) -> Result<(), String> {
    if app.try_state::<Tray>().is_some() {
        return Ok(());
    }
    install(&app, linked).map_err(|e| e.to_string())
}

fn install(app: &AppHandle, linked: bool) -> tauri::Result<()> {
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
    let builder = builder.icon_templated(lens());
    #[cfg(not(target_os = "macos"))]
    let builder = builder.icon(app.default_window_icon().unwrap().clone());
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
    app.manage(Tray(line));
    Ok(())
}
