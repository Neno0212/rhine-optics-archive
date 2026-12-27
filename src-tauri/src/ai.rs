use crate::storage::{load_ai_config, save_ai_config, StoredAiConfig};
use reqwest::header::{AUTHORIZATION, CONTENT_TYPE, RETRY_AFTER};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;
use tauri::AppHandle;
use url::Url;

static KEY_CURSOR: AtomicUsize = AtomicUsize::new(0);

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AiAnalysisDto {
    pub title: Option<String>,
    pub category: Option<String>,
    pub tags: Vec<String>,
    #[serde(rename = "abstract")]
    pub abstract_text: Option<String>,
    pub ocr_text: Option<String>,
    pub used_route: Option<String>,
}

struct AiRoute {
    label: &'static str,
    base_url: String,
    model: String,
    keys: Vec<String>,
}

enum AttemptOutcome {
    Success(AiAnalysisDto),
    Retryable {
        message: String,
        retry_after_secs: Option<u64>,
        rotate_key: bool,
    },
    SwitchKey {
        message: String,
    },
    SwitchRoute {
        message: String,
    },
}

fn normalize_base_url(raw: &str) -> String {
    raw.trim().trim_end_matches('/').to_string()
}

fn parse_api_keys(raw: &str) -> Vec<String> {
    let mut keys = Vec::new();
    for part in raw.split(|c| matches!(c, '\n' | '\r' | ',' | ';')) {
        let trimmed = part.trim();
        if !trimmed.is_empty() && !keys.iter().any(|k| k == trimmed) {
            keys.push(trimmed.to_string());
        }
    }
    keys
}

fn is_localhost_url(base_url: &str) -> bool {
    if let Ok(parsed) = Url::parse(base_url) {
        matches!(parsed.host_str(), Some("localhost" | "127.0.0.1" | "::1"))
    } else {
        false
    }
}

fn build_ai_client() -> Result<Client, String> {
    Client::builder()
        .timeout(Duration::from_secs(75))
        .build()
        .map_err(|e| format!("初始化 AI 请求客户端失败: {e}"))
}

fn is_vision_model_id(id: &str) -> bool {
    let low = id.to_ascii_lowercase();
    const PATTERNS: &[&str] = &[
        "vl",
        "vision",
        "omni",
        "multimodal",
        "gemini",
        "gemma",
        "gpt-4o",
        "gpt-4.1",
        "claude-3",
        "claude-4",
        "pixtral",
        "internvl",
        "minicpm",
        "glm-4v",
        "llama-4",
    ];
    PATTERNS.iter().any(|p| low.contains(p))
}

fn strip_think_and_fences(raw: &str) -> String {
    let mut text = raw.to_string();
    loop {
        let low = text.to_ascii_lowercase();
        let Some(start) = low.find("<think>") else {
            break;
        };
        if let Some(rel_end) = low[start..].find("</think>") {
            let end = start + rel_end + "</think>".len();
            text.replace_range(start..end, "");
        } else {
            text.truncate(start);
            break;
        }
    }
    let cleaned = text
        .replace("```json", "")
        .replace("```JSON", "")
        .replace("```", "");
    cleaned.trim().to_string()
}

fn extract_json_object(raw: &str) -> Result<serde_json::Value, String> {
    let cleaned = strip_think_and_fences(raw);
    if let Ok(val) = serde_json::from_str::<serde_json::Value>(&cleaned) {
        if val.is_object() {
            return Ok(val);
        }
    }
    if let (Some(start), Some(end)) = (cleaned.find('{'), cleaned.rfind('}')) {
        if end > start {
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(&cleaned[start..=end]) {
                if val.is_object() {
                    return Ok(val);
                }
            }
        }
    }
    Err("无法从模型响应中解析合法 JSON，请重试或更换支持视觉识图的模型。".to_string())
}

fn extract_message_text(choice_msg: &serde_json::Value) -> Option<String> {
    let content = choice_msg.get("content")?;
    if let Some(s) = content.as_str() {
        return Some(s.to_string());
    }
    if let Some(arr) = content.as_array() {
        let mut combined = String::new();
        for part in arr {
            if let Some(t) = part.get("text").and_then(|v| v.as_str()) {
                combined.push_str(t);
            }
        }
        if !combined.is_empty() {
            return Some(combined);
        }
    }
    None
}

fn parse_retry_after_secs(headers: &reqwest::header::HeaderMap) -> Option<u64> {
    let raw = headers.get(RETRY_AFTER)?.to_str().ok()?.trim();
    let secs = raw.parse::<f64>().ok()?;
    if !secs.is_finite() || secs <= 0.0 {
        return None;
    }
    Some((secs.ceil() as u64).clamp(2, 45))
}

async fn invoke_vision_once(
    client: &Client,
    route: &AiRoute,
    api_key: &str,
    system_prompt: &str,
    filename: &str,
    image_data_url: &str,
    categories: &[String],
) -> AttemptOutcome {
    let payload = json!({
        "model": route.model,
        "temperature": 0.2,
        "max_tokens": 512,
        "messages": [
            { "role": "system", "content": system_prompt },
            {
                "role": "user",
                "content": [
                    { "type": "text", "text": format!("原始文件名：{filename}。请分析此图像并输出 JSON。") },
                    { "type": "image_url", "image_url": { "url": image_data_url } }
                ]
            }
        ]
    });

    let mut req = client
        .post(format!("{}/chat/completions", route.base_url))
        .header(CONTENT_TYPE, "application/json");
    if !api_key.is_empty() {
        req = req.header(AUTHORIZATION, format!("Bearer {api_key}"));
    }

    let resp = match req.json(&payload).send().await {
        Ok(r) => r,
        Err(e) => {
            return AttemptOutcome::Retryable {
                message: format!("{}网络超时或断开: {e}", route.label),
                retry_after_secs: None,
                rotate_key: false,
            };
        }
    };

    let status = resp.status();
    let code = status.as_u16();
    let retry_after_secs = parse_retry_after_secs(resp.headers());

    if !status.is_success() {
        let body = resp.text().await.unwrap_or_default();
        let low = body.to_ascii_lowercase();

        if code == 429 {
            return AttemptOutcome::Retryable {
                message: format!("{}触发 RPM 限流 (HTTP 429)", route.label),
                retry_after_secs,
                rotate_key: true,
            };
        }
        if code == 408 || code == 500 || code == 502 || code == 503 || code == 504 || code == 529 {
            return AttemptOutcome::Retryable {
                message: format!("{}服务暂时繁忙 (HTTP {code})", route.label),
                retry_after_secs,
                rotate_key: true,
            };
        }
        if code == 401 || code == 403 {
            return AttemptOutcome::SwitchKey {
                message: format!("{} API Key 无效或无权限 (HTTP {code})", route.label),
            };
        }
        if (code == 400 || code == 422)
            && (low.contains("image_url")
                || low.contains("vision")
                || low.contains("multimodal")
                || low.contains("content")
                || low.contains("image"))
        {
            return AttemptOutcome::SwitchRoute {
                message: format!(
                    "{}当前模型 ({}) 不支持视觉识图，请换用 Vision / VL 模型",
                    route.label, route.model
                ),
            };
        }
        let preview: String = body.chars().take(160).collect();
        return AttemptOutcome::SwitchRoute {
            message: format!("{}返回错误 (HTTP {status}): {preview}", route.label),
        };
    }

    let json_resp: serde_json::Value = match resp.json().await {
        Ok(v) => v,
        Err(e) => {
            return AttemptOutcome::Retryable {
                message: format!("{}响应 JSON 解析失败: {e}", route.label),
                retry_after_secs: None,
                rotate_key: false,
            };
        }
    };

    let msg = &json_resp["choices"][0]["message"];
    let Some(raw_text) = extract_message_text(msg) else {
        return AttemptOutcome::Retryable {
            message: format!("{}返回内容为空", route.label),
            retry_after_secs: None,
            rotate_key: false,
        };
    };

    let parsed = match extract_json_object(&raw_text) {
        Ok(v) => v,
        Err(e) => {
            return AttemptOutcome::Retryable {
                message: format!("{}{e}", route.label),
                retry_after_secs: None,
                rotate_key: false,
            };
        }
    };

    let title = parsed
        .get("title")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let category = parsed
        .get("category")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|c| categories.iter().any(|allowed| allowed == c));

    let tags: Vec<String> = parsed
        .get("tags")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|x| x.as_str())
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .take(6)
                .collect()
        })
        .unwrap_or_default();

    let abstract_text = parsed
        .get("abstract")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let ocr_text = parsed
        .get("ocrText")
        .or_else(|| parsed.get("ocr_text"))
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    AttemptOutcome::Success(AiAnalysisDto {
        title,
        category,
        tags,
        abstract_text,
        ocr_text,
        used_route: Some(format!("{} · {}", route.label, route.model)),
    })
}

#[tauri::command]
pub fn ai_get_config(app: AppHandle) -> Result<StoredAiConfig, String> {
    load_ai_config(&app)
}

#[tauri::command]
pub fn ai_save_config(app: AppHandle, config: StoredAiConfig) -> Result<(), String> {
    save_ai_config(&app, &config)
}

#[tauri::command]
pub async fn ai_list_models(base_url: String, api_key: String) -> Result<Vec<String>, String> {
    let base = normalize_base_url(&base_url);
    if base.is_empty() {
        return Err("请先填写 API Base URL".to_string());
    }
    let keys = parse_api_keys(&api_key);
    let key = keys.first().map(|s| s.as_str()).unwrap_or("");
    if key.is_empty() && !is_localhost_url(&base) {
        return Err("请先填写 API Key 再拉取模型列表".to_string());
    }

    let client = build_ai_client()?;
    let mut req = client.get(format!("{base}/models"));
    if !key.is_empty() {
        req = req.header(AUTHORIZATION, format!("Bearer {key}"));
    }

    let resp = req
        .send()
        .await
        .map_err(|e| format!("连接模型列表接口失败: {e}"))?;

    let status = resp.status();
    if !status.is_success() {
        let body = resp.text().await.unwrap_or_default();
        if status.as_u16() == 401 || status.as_u16() == 403 {
            return Err("API Key 无效或无权限（HTTP 401/403），请检查后重试".to_string());
        }
        let preview: String = body.chars().take(160).collect();
        return Err(format!("拉取模型列表失败 (HTTP {status}): {preview}"));
    }

    let payload: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("解析模型列表 JSON 失败: {e}"))?;

    let mut vision_models = Vec::new();
    let mut other_models = Vec::new();
    if let Some(items) = payload["data"].as_array() {
        for item in items {
            if let Some(id) = item["id"].as_str() {
                if !id.trim().is_empty() {
                    if is_vision_model_id(id) {
                        vision_models.push(id.to_string());
                    } else {
                        other_models.push(id.to_string());
                    }
                }
            }
        }
    }

    vision_models.sort_by_key(|s| s.to_ascii_lowercase());
    other_models.sort_by_key(|s| s.to_ascii_lowercase());
    vision_models.extend(other_models);

    if vision_models.is_empty() {
        return Err("接口未返回可用模型，请检查 Base URL 是否以 /v1 结尾".to_string());
    }
    Ok(vision_models)
}

#[tauri::command]
pub async fn ai_analyze_image(
    app: AppHandle,
    image_data_url: String,
    categories: Vec<String>,
    filename: String,
    override_config: Option<StoredAiConfig>,
) -> Result<AiAnalysisDto, String> {
    let cfg = match override_config {
        Some(c) => c,
        None => load_ai_config(&app)?,
    };

    let mut routes: Vec<AiRoute> = Vec::new();

    let primary_base = normalize_base_url(&cfg.base_url);
    let primary_model = cfg.model.trim().to_string();
    let primary_keys = parse_api_keys(&cfg.api_key);
    if !primary_base.is_empty()
        && !primary_model.is_empty()
        && (!primary_keys.is_empty() || is_localhost_url(&primary_base))
    {
        routes.push(AiRoute {
            label: "主线路",
            base_url: primary_base,
            model: primary_model,
            keys: if primary_keys.is_empty() {
                vec![String::new()]
            } else {
                primary_keys
            },
        });
    }

    let fb_base = normalize_base_url(&cfg.fallback_base_url);
    let fb_model = cfg.fallback_model.trim().to_string();
    let fb_keys = parse_api_keys(&cfg.fallback_api_key);
    if !fb_base.is_empty()
        && !fb_model.is_empty()
        && (!fb_keys.is_empty() || is_localhost_url(&fb_base))
    {
        routes.push(AiRoute {
            label: "备用线路",
            base_url: fb_base,
            model: fb_model,
            keys: if fb_keys.is_empty() {
                vec![String::new()]
            } else {
                fb_keys
            },
        });
    }

    if routes.is_empty() {
        return Err("请先在设置中填写有效的 AI 接口地址、模型与 API Key（或配置本地 Ollama）".to_string());
    }

    let track_list = categories.join("、");
    let system_prompt = format!(
        "你是「莱茵生命光学影像档案库」的图像编目专家。请观察图片内容，并严格只返回一段合法 JSON 对象，不要包含 Markdown 代码块或任何多余说明文字。字段如下：\n\
        - title: 简短精炼的中文标题（不超过 16 个字）\n\
        - category: 必须从以下 5 条轨道名称中完全原样选择一个最匹配的：{track_list}\n\
        - tags: 字符串数组，3 到 5 个简洁精准的中文或英文分类标签\n\
        - abstract: 一句莱茵实验室档案风格的简洁客观光学观测备注（20 到 60 个字）\n\
        - ocrText: 图片中清晰可见的文字（若无文字则返回空字符串 \"\"）"
    );

    let client = build_ai_client()?;
    let max_retries = cfg.max_retries.min(5) as usize;
    let mut errors: Vec<String> = Vec::new();

    for route in &routes {
        let key_count = route.keys.len().max(1);
        let start_idx = KEY_CURSOR.fetch_add(1, Ordering::Relaxed) % key_count;
        let mut key_offset = 0usize;
        let mut attempt = 0usize;

        while attempt <= max_retries {
            let key_idx = (start_idx + key_offset) % key_count;
            let api_key = &route.keys[key_idx];

            match invoke_vision_once(
                &client,
                route,
                api_key,
                &system_prompt,
                &filename,
                &image_data_url,
                &categories,
            )
            .await
            {
                AttemptOutcome::Success(dto) => return Ok(dto),
                AttemptOutcome::SwitchRoute { message } => {
                    errors.push(message);
                    break;
                }
                AttemptOutcome::SwitchKey { message } => {
                    errors.push(message);
                    key_offset += 1;
                    if key_offset >= key_count {
                        break;
                    }
                    attempt += 1;
                }
                AttemptOutcome::Retryable {
                    message,
                    retry_after_secs,
                    rotate_key,
                } => {
                    errors.push(message);
                    if attempt >= max_retries {
                        break;
                    }
                    attempt += 1;
                    if rotate_key && key_count > 1 && key_offset + 1 < key_count {
                        key_offset += 1;
                        tokio::time::sleep(Duration::from_secs(1)).await;
                    } else {
                        if rotate_key && key_count > 1 {
                            key_offset += 1;
                        }
                        let backoff_secs = retry_after_secs
                            .unwrap_or_else(|| (5u64 * (1u64 << (attempt - 1).min(3))).min(30));
                        tokio::time::sleep(Duration::from_secs(backoff_secs)).await;
                    }
                }
            }
        }
    }

    let summary = errors
        .last()
        .cloned()
        .unwrap_or_else(|| "视觉 AI 请求失败".to_string());
    Err(if routes.len() > 1 {
        format!("主/备线路均失败：{summary}")
    } else {
        summary
    })
}
