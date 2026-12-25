use crate::storage::{clear_auth, load_auth, save_auth, StoredAuth};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use chrono::Local;
use reqwest::header::{HeaderMap, HeaderValue, COOKIE, ORIGIN, REFERER, USER_AGENT};
use reqwest::multipart;
use serde::Serialize;
use tauri::AppHandle;
use url::Url;

const UA: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BiliAccountDto {
    pub logged_in: bool,
    pub uid: Option<String>,
    pub uname: Option<String>,
    pub face: Option<String>,
    pub updated_at: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QrGenerateDto {
    pub url: String,
    pub qrcode_key: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QrPollDto {
    pub status: String,
    pub message: String,
    pub account: Option<BiliAccountDto>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UploadImageDto {
    pub url: String,
    pub width: u32,
    pub height: u32,
}

fn build_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent(UA)
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| format!("初始化 HTTP 客户端失败: {e}"))
}

fn cookie_header(auth: &StoredAuth) -> String {
    if auth.bili_jct.is_empty() {
        format!("SESSDATA={}", auth.sessdata)
    } else {
        format!("SESSDATA={}; bili_jct={}", auth.sessdata, auth.bili_jct)
    }
}

async fn fetch_nav_profile(
    client: &reqwest::Client,
    sessdata: &str,
    bili_jct: &str,
) -> Result<StoredAuth, String> {
    let mut headers = HeaderMap::new();
    let cookie_val = if bili_jct.is_empty() {
        format!("SESSDATA={sessdata}")
    } else {
        format!("SESSDATA={sessdata}; bili_jct={bili_jct}")
    };
    headers.insert(
        COOKIE,
        HeaderValue::from_str(&cookie_val).map_err(|_| "Cookie 格式非法".to_string())?,
    );
    headers.insert(REFERER, HeaderValue::from_static("https://www.bilibili.com/"));

    let resp = client
        .get("https://api.bilibili.com/x/web-interface/nav")
        .headers(headers)
        .send()
        .await
        .map_err(|e| format!("校验 B 站账号失败: {e}"))?;

    let json: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("解析 B 站用户信息失败: {e}"))?;

    let is_login = json["data"]["isLogin"].as_bool().unwrap_or(false);
    if !is_login {
        return Err("B 站登录态无效或已过期，请重新扫码登录".to_string());
    }

    let uid = json["data"]["mid"].as_i64().map(|v| v.to_string());
    let uname = json["data"]["uname"].as_str().map(|s| s.to_string());
    let face = json["data"]["face"].as_str().map(|s| s.to_string());

    Ok(StoredAuth {
        sessdata: sessdata.to_string(),
        bili_jct: bili_jct.to_string(),
        uid,
        uname,
        face,
        updated_at: Some(Local::now().format("%Y-%m-%d %H:%M").to_string()),
    })
}

fn extract_cookie_value(headers: &HeaderMap, key: &str) -> Option<String> {
    let prefix = format!("{key}=");
    for val in headers.get_all(reqwest::header::SET_COOKIE) {
        if let Ok(s) = val.to_str() {
            if let Some(rest) = s.strip_prefix(&prefix) {
                if let Some((cookie_v, _)) = rest.split_once(';') {
                    if !cookie_v.is_empty() {
                        return Some(cookie_v.to_string());
                    }
                }
            }
        }
    }
    None
}

#[tauri::command]
pub async fn bili_get_account(app: AppHandle) -> Result<BiliAccountDto, String> {
    match load_auth(&app)? {
        Some(auth) => Ok(BiliAccountDto {
            logged_in: true,
            uid: auth.uid,
            uname: auth.uname,
            face: auth.face,
            updated_at: auth.updated_at,
        }),
        None => Ok(BiliAccountDto {
            logged_in: false,
            uid: None,
            uname: None,
            face: None,
            updated_at: None,
        }),
    }
}

#[tauri::command]
pub async fn bili_logout(app: AppHandle) -> Result<(), String> {
    clear_auth(&app)
}

#[tauri::command]
pub async fn bili_save_cookie(
    app: AppHandle,
    sessdata: String,
    bili_jct: String,
) -> Result<BiliAccountDto, String> {
    let client = build_client()?;
    let verified = fetch_nav_profile(&client, sessdata.trim(), bili_jct.trim()).await?;
    save_auth(&app, &verified)?;
    Ok(BiliAccountDto {
        logged_in: true,
        uid: verified.uid,
        uname: verified.uname,
        face: verified.face,
        updated_at: verified.updated_at,
    })
}

#[tauri::command]
pub async fn bili_qrcode_generate() -> Result<QrGenerateDto, String> {
    let client = build_client()?;
    let resp = client
        .get("https://passport.bilibili.com/x/passport-login/web/qrcode/generate")
        .header(REFERER, "https://www.bilibili.com/")
        .send()
        .await
        .map_err(|e| format!("请求 B 站登录二维码失败: {e}"))?;

    let json: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("解析二维码响应失败: {e}"))?;

    if json["code"].as_i64() != Some(0) {
        return Err(format!(
            "B 站接口返回错误: {}",
            json["message"].as_str().unwrap_or("未知错误")
        ));
    }

    let url = json["data"]["url"]
        .as_str()
        .ok_or("未返回二维码链接")?
        .to_string();
    let qrcode_key = json["data"]["qrcode_key"]
        .as_str()
        .ok_or("未返回 qrcode_key")?
        .to_string();

    Ok(QrGenerateDto { url, qrcode_key })
}

#[tauri::command]
pub async fn bili_qrcode_poll(app: AppHandle, qrcode_key: String) -> Result<QrPollDto, String> {
    let client = build_client()?;
    let resp = client
        .get("https://passport.bilibili.com/x/passport-login/web/qrcode/poll")
        .query(&[("qrcode_key", qrcode_key.as_str())])
        .header(REFERER, "https://www.bilibili.com/")
        .send()
        .await
        .map_err(|e| format!("轮询扫码状态失败: {e}"))?;

    let resp_headers = resp.headers().clone();
    let json: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("解析扫码状态失败: {e}"))?;

    let code = json["data"]["code"].as_i64().unwrap_or(-1);
    match code {
        86101 => Ok(QrPollDto {
            status: "waiting".into(),
            message: "请使用手机 B 站 App 扫描二维码…".into(),
            account: None,
        }),
        86090 => Ok(QrPollDto {
            status: "scanned".into(),
            message: "已扫描！请在手机上点击「确认登录」".into(),
            account: None,
        }),
        86038 => Ok(QrPollDto {
            status: "expired".into(),
            message: "二维码已过期，请重新生成".into(),
            account: None,
        }),
        0 => {
            let mut sessdata = extract_cookie_value(&resp_headers, "SESSDATA");
            let mut bili_jct = extract_cookie_value(&resp_headers, "bili_jct");

            // Fallback: Bilibili also embeds SESSDATA & bili_jct in data.url query params
            if let Some(auth_url) = json["data"]["url"].as_str() {
                if let Ok(parsed) = Url::parse(auth_url) {
                    for (k, v) in parsed.query_pairs() {
                        if k == "SESSDATA" && sessdata.is_none() {
                            sessdata = Some(v.into_owned());
                        } else if k == "bili_jct" && bili_jct.is_none() {
                            bili_jct = Some(v.into_owned());
                        }
                    }
                }
            }

            let sess = sessdata.ok_or("登录成功但未能提取 SESSDATA")?;
            let jct = bili_jct.unwrap_or_default();
            let profile = fetch_nav_profile(&client, &sess, &jct).await?;
            save_auth(&app, &profile)?;

            Ok(QrPollDto {
                status: "confirmed".into(),
                message: format!(
                    "登录成功 · 欢迎回来，{}",
                    profile.uname.as_deref().unwrap_or("B站用户")
                ),
                account: Some(BiliAccountDto {
                    logged_in: true,
                    uid: profile.uid,
                    uname: profile.uname,
                    face: profile.face,
                    updated_at: profile.updated_at,
                }),
            })
        }
        _ => Ok(QrPollDto {
            status: "error".into(),
            message: json["data"]["message"]
                .as_str()
                .unwrap_or("扫码状态异常")
                .to_string(),
            account: None,
        }),
    }
}

#[tauri::command]
pub async fn bili_upload_image(
    app: AppHandle,
    bytes: Vec<u8>,
    filename: String,
    mime: String,
) -> Result<UploadImageDto, String> {
    let auth = load_auth(&app)?.ok_or("尚未登录 B 站账号，请先在设置中扫码登录")?;
    let client = build_client()?;

    let mut last_err = String::new();

    // 1. Primary: POST https://member.bilibili.com/x/vu/web/cover/up (-> /bfs/archive/, permanent!)
    // Both /x/dynamic/feed/draw/upload_bfs and /x/article/creative/article/upcover now store
    // unreferenced images under /bfs/new_dyn/ and auto-delete them (NoSuchKey) after ~1 hour.
    // The video cover endpoint stores under /bfs/archive/ which persists long-term.
    let is_gif =
        mime.eq_ignore_ascii_case("image/gif") || filename.to_lowercase().ends_with(".gif");
    if !is_gif {
        let cover_data_url = format!("data:{mime};base64,{}", BASE64.encode(&bytes));
        let body = url::form_urlencoded::Serializer::new(String::new())
            .append_pair("csrf", &auth.bili_jct)
            .append_pair("cover", &cover_data_url)
            .finish();

        let mut cover_headers = HeaderMap::new();
        cover_headers.insert(
            COOKIE,
            HeaderValue::from_str(&cookie_header(&auth))
                .map_err(|_| "Cookie 构造失败".to_string())?,
        );
        cover_headers.insert(
            ORIGIN,
            HeaderValue::from_static("https://member.bilibili.com"),
        );
        cover_headers.insert(
            REFERER,
            HeaderValue::from_static("https://member.bilibili.com/"),
        );
        cover_headers.insert(USER_AGENT, HeaderValue::from_static(UA));
        cover_headers.insert(
            reqwest::header::CONTENT_TYPE,
            HeaderValue::from_static("application/x-www-form-urlencoded"),
        );

        match client
            .post("https://member.bilibili.com/x/vu/web/cover/up")
            .headers(cover_headers)
            .body(body)
            .send()
            .await
        {
            Ok(resp) => match resp.json::<serde_json::Value>().await {
                Ok(json) => {
                    let code = json["code"].as_i64().unwrap_or(-1);
                    if code == 0 {
                        if let Some(raw_url) = json["data"]["url"].as_str() {
                            if !raw_url.is_empty() {
                                let https_url = raw_url.replacen("http://", "https://", 1);
                                crate::storage::cache_save_image(&app, &https_url, &mime, &bytes);
                                return Ok(UploadImageDto {
                                    url: https_url,
                                    width: 0,
                                    height: 0,
                                });
                            }
                        }
                        last_err = "cover/up 未返回图片链接".to_string();
                    } else if code == -101 || code == -111 {
                        return Err(
                            "B 站登录态已过期或 CSRF 失效，请在设置中重新扫码登录".to_string()
                        );
                    } else {
                        last_err = format!(
                            "cover/up (code {code}): {}",
                            json["message"].as_str().unwrap_or("上传被拒绝")
                        );
                    }
                }
                Err(e) => last_err = format!("解析 cover/up 响应失败: {e}"),
            },
            Err(e) => last_err = format!("请求 cover/up 失败: {e}"),
        }
    }

    // 2. Fallback (and GIF primary): POST https://api.bilibili.com/x/upload/web/image (bucket=openplatform)
    let file_part = multipart::Part::bytes(bytes.clone())
        .file_name(filename)
        .mime_str(&mime)
        .map_err(|e| format!("构建图片表单失败: {e}"))?;

    let mut form = multipart::Form::new()
        .text("bucket", "openplatform")
        .part("file", file_part);

    if !auth.bili_jct.is_empty() {
        form = form.text("csrf", auth.bili_jct.clone());
    }

    let mut headers = HeaderMap::new();
    headers.insert(
        COOKIE,
        HeaderValue::from_str(&cookie_header(&auth)).map_err(|_| "Cookie 构造失败".to_string())?,
    );
    headers.insert(
        REFERER,
        HeaderValue::from_static("https://www.bilibili.com/"),
    );
    headers.insert(
        ORIGIN,
        HeaderValue::from_static("https://www.bilibili.com"),
    );
    headers.insert(USER_AGENT, HeaderValue::from_static(UA));

    let resp = client
        .post("https://api.bilibili.com/x/upload/web/image")
        .headers(headers)
        .multipart(form)
        .send()
        .await
        .map_err(|e| format!("上传至 B 站网络失败: {e} ({last_err})"))?;

    let json: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("解析 B 站上传响应失败: {e}"))?;

    let code = json["code"].as_i64().unwrap_or(-1);
    if code != 0 {
        let msg = json["message"].as_str().unwrap_or("上传被拒绝");
        if code == -101 || code == -111 {
            return Err("B 站登录态已过期或 CSRF 失效，请在设置中重新扫码登录".to_string());
        }
        return Err(format!(
            "B 站上传失败 (code {code}): {msg}{}",
            if last_err.is_empty() {
                String::new()
            } else {
                format!(" | 主通道: {last_err}")
            }
        ));
    }

    let raw_url = json["data"]["location"]
        .as_str()
        .or_else(|| json["data"]["url"].as_str())
        .ok_or("B 站未返回图片直链")?;
    let https_url = raw_url.replacen("http://", "https://", 1);

    crate::storage::cache_save_image(&app, &https_url, &mime, &bytes);

    Ok(UploadImageDto {
        url: https_url,
        width: 0,
        height: 0,
    })
}

#[tauri::command]
pub async fn proxy_fetch_image(app: AppHandle, url: String) -> Result<String, String> {
    // 1. Check local persistent disk cache first (instant offline-safe load)
    if let Some((mime, bytes)) = crate::storage::cache_load_image(&app, &url) {
        return Ok(format!("data:{mime};base64,{}", BASE64.encode(bytes)));
    }

    let parsed = Url::parse(&url).map_err(|_| "图片链接格式无效".to_string())?;
    let host = parsed.host_str().unwrap_or("");
    let allowed = host == "hdslb.com"
        || host.ends_with(".hdslb.com")
        || host == "bilibili.com"
        || host.ends_with(".bilibili.com");
    if !allowed {
        return Err("仅代理白名单 B 站图床域名".to_string());
    }

    let client = build_client()?;
    let resp = client
        .get(parsed)
        .header(REFERER, "https://www.bilibili.com/")
        .header(USER_AGENT, UA)
        .send()
        .await
        .map_err(|e| format!("拉取图片失败: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("图片请求返回状态码 {}", resp.status()));
    }

    let mime = resp
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("image/webp")
        .split(';')
        .next()
        .unwrap_or("image/webp")
        .to_string();

    let data = resp
        .bytes()
        .await
        .map_err(|e| format!("读取图片字节失败: {e}"))?;

    crate::storage::cache_save_image(&app, &url, &mime, &data);

    Ok(format!("data:{mime};base64,{}", BASE64.encode(data)))
}
