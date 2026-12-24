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

fn write_private_file(path: &PathBuf, content: &str) -> Result<(), String> {
    fs::write(path, content).map_err(|e| format!("写入文件失败: {e}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
    }
    Ok(())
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
    write_private_file(&path, &raw)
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
    fs::write(&path, raw).map_err(|e| format!("保存相册失败: {e}"))
}
