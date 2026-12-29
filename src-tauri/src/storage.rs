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

pub fn app_dir(app: &AppHandle) -> Result<PathBuf, String> {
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
    let auth: StoredAuth = serde_json::from_str(&raw).map_err(|e| format!("解析凭证失败: {e}"))?;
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

pub fn cache_key(url: &str) -> String {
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
    let Ok(root) = app_dir(app) else { return 0 };
    // A source can be shared by multiple records. Only release unreferenced files
    // after the index change is committed successfully.
    let Ok(in_use) = crate::vault::sources(&root) else {
        return 0;
    };
    let mut removed = 0usize;
    for url in urls {
        if url.is_empty() || url.starts_with("data:") || in_use.contains(url) {
            continue;
        }
        if url.starts_with("vault:") {
            if let Ok(id) = crate::vault::key(url) {
                let _ = fs::remove_file(root.join("thumbnails").join(id));
                if fs::remove_file(root.join("originals").join(id)).is_ok() {
                    removed += 1;
                }
            }
            continue;
        }
        let key = cache_key(url);
        let _ = fs::remove_file(root.join("thumbnails").join(&key));
        let bin = dir.join(format!("{key}.bin"));
        let mime = dir.join(format!("{key}.mime"));
        if bin.exists() && fs::remove_file(&bin).is_ok() {
            removed += 1;
        }
        let _ = fs::remove_file(&mime);
    }
    removed
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredAiConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default = "default_ai_provider")]
    pub provider_id: String,
    #[serde(default = "default_ai_base_url")]
    pub base_url: String,
    #[serde(default)]
    pub api_key: String,
    #[serde(default = "default_ai_model")]
    pub model: String,
    #[serde(default = "default_true")]
    pub auto_route_track: bool,
    #[serde(default = "default_true")]
    pub dedup_enabled: bool,
    #[serde(default = "default_rpm_limit")]
    pub rpm_limit: u32,
    #[serde(default = "default_max_retries")]
    pub max_retries: u32,
    #[serde(default)]
    pub fallback_base_url: String,
    #[serde(default)]
    pub fallback_api_key: String,
    #[serde(default)]
    pub fallback_model: String,
}

fn default_ai_provider() -> String {
    "amd_radeon_cloud".to_string()
}

fn default_ai_base_url() -> String {
    "https://developer.amd.com.cn/radeon/api/v1".to_string()
}

fn default_ai_model() -> String {
    "Qwen/Qwen2.5-VL-72B-Instruct".to_string()
}

fn default_true() -> bool {
    true
}

fn default_rpm_limit() -> u32 {
    5
}

fn default_max_retries() -> u32 {
    3
}

impl Default for StoredAiConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            provider_id: default_ai_provider(),
            base_url: default_ai_base_url(),
            api_key: String::new(),
            model: default_ai_model(),
            auto_route_track: true,
            dedup_enabled: true,
            rpm_limit: default_rpm_limit(),
            max_retries: default_max_retries(),
            fallback_base_url: String::new(),
            fallback_api_key: String::new(),
            fallback_model: String::new(),
        }
    }
}

pub fn load_ai_config(app: &AppHandle) -> Result<StoredAiConfig, String> {
    let path = app_dir(app)?.join("ai_config.json");
    if !path.exists() {
        return Ok(StoredAiConfig::default());
    }
    let raw = fs::read_to_string(&path).map_err(|e| format!("读取 AI 配置失败: {e}"))?;
    let cfg: StoredAiConfig =
        serde_json::from_str(&raw).map_err(|e| format!("解析 AI 配置失败: {e}"))?;
    Ok(cfg)
}

pub fn save_ai_config(app: &AppHandle, cfg: &StoredAiConfig) -> Result<(), String> {
    let path = app_dir(app)?.join("ai_config.json");
    let raw = serde_json::to_string_pretty(cfg).map_err(|e| format!("序列化 AI 配置失败: {e}"))?;
    write_atomic(&path, &raw, true)
}
