use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct StoredAuth {
    pub sessdata: String,
    pub bili_jct: String,
    pub uid: Option<String>,
    pub uname: Option<String>,
    pub face: Option<String>,
    pub updated_at: Option<String>,
}

fn app_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("无法获取应用数据目录: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("创建数据目录失败: {e}"))?;
    Ok(dir)
}

fn write_atomic(path: &PathBuf, content: &str, private: bool) -> Result<(), String> {
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, content).map_err(|e| format!("写入临时文件失败: {e}"))?;
    #[cfg(unix)]
    if private {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&tmp, fs::Permissions::from_mode(0o600));
    }
    fs::rename(&tmp, path).map_err(|e| format!("保存文件失败: {e}"))?;
    Ok(())
}

pub fn open_data_dir(app: &AppHandle) -> Result<String, String> {
    let dir = app_dir(app)?;
    let path_str = dir.to_string_lossy().to_string();
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&dir)
            .spawn()
            .map_err(|e| format!("无法在 Finder 中打开目录: {e}"))?;
    }
    #[cfg(target_os = "linux")]
    {
        let _ = std::process::Command::new("xdg-open").arg(&dir).spawn();
    }
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("explorer").arg(&dir).spawn();
    }
    Ok(path_str)
}

pub fn load_auth(app: &AppHandle) -> Result<Option<StoredAuth>, String> {
    let path = app_dir(app)?.join("auth.json");
    if !path.exists() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&path).map_err(|e| format!("读取凭证失败: {e}"))?;
    let auth: StoredAuth =
        serde_json::from_str(&raw).map_err(|e| format!("解析凭证失败: {e}"))?;
    if auth.sessdata.trim().is_empty() {
        return Ok(None);
    }
    Ok(Some(auth))
}

pub fn save_auth(app: &AppHandle, auth: &StoredAuth) -> Result<(), String> {
    let path = app_dir(app)?.join("auth.json");
    let raw = serde_json::to_string_pretty(auth).map_err(|e| format!("序列化凭证失败: {e}"))?;
    write_atomic(&path, &raw, true)
}

pub fn clear_auth(app: &AppHandle) -> Result<(), String> {
    let path = app_dir(app)?.join("auth.json");
    if path.exists() {
        fs::remove_file(&path).map_err(|e| format!("清除凭证失败: {e}"))?;
    }
    Ok(())
}

pub fn load_album_json(app: &AppHandle) -> Result<serde_json::Value, String> {
    let path = app_dir(app)?.join("album.json");
    if !path.exists() {
        return Ok(serde_json::Value::Array(vec![]));
    }
    let raw = fs::read_to_string(&path).map_err(|e| format!("读取相册失败: {e}"))?;
    let val: serde_json::Value =
        serde_json::from_str(&raw).map_err(|e| format!("解析相册失败: {e}"))?;
    Ok(val)
}

pub fn save_album_json(app: &AppHandle, records: &serde_json::Value) -> Result<(), String> {
    let path = app_dir(app)?.join("album.json");
    let raw =
        serde_json::to_string_pretty(records).map_err(|e| format!("序列化相册失败: {e}"))?;
    write_atomic(&path, &raw, false)
}

fn cache_key(url: &str) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for b in url.as_bytes() {
        hash ^= u64::from(*b);
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{hash:016x}")
}

fn cache_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app_dir(app)?.join("cache");
    fs::create_dir_all(&dir).map_err(|e| format!("创建图片缓存目录失败: {e}"))?;
    Ok(dir)
}

pub fn cache_save_image(app: &AppHandle, url: &str, mime: &str, bytes: &[u8]) {
    if bytes.is_empty() {
        return;
    }
    if let Ok(dir) = cache_dir(app) {
        let key = cache_key(url);
        let _ = fs::write(dir.join(format!("{key}.bin")), bytes);
        let _ = fs::write(dir.join(format!("{key}.mime")), mime.as_bytes());
    }
}

pub fn cache_load_image(app: &AppHandle, url: &str) -> Option<(String, Vec<u8>)> {
    let dir = cache_dir(app).ok()?;
    let key = cache_key(url);
    let bytes = fs::read(dir.join(format!("{key}.bin"))).ok()?;
    if bytes.is_empty() {
        return None;
    }
    let mime = fs::read_to_string(dir.join(format!("{key}.mime")))
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "image/webp".to_string());
    Some((mime, bytes))
}

pub fn cache_delete_images(app: &AppHandle, urls: &[String]) -> usize {
    let Ok(dir) = cache_dir(app) else {
        return 0;
    };
    let mut removed = 0usize;
    for url in urls {
        if url.is_empty() || url.starts_with("data:") {
            continue;
        }
        let key = cache_key(url);
        let bin = dir.join(format!("{key}.bin"));
        let mime = dir.join(format!("{key}.mime"));
        if bin.exists() && fs::remove_file(&bin).is_ok() {
            removed += 1;
        }
        let _ = fs::remove_file(&mime);
    }
    removed
}
