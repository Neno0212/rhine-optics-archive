use crate::storage::{load_ai_config, save_ai_config, StoredAiConfig};
use reqwest::header::{AUTHORIZATION, CONTENT_TYPE};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::time::Duration;
use tauri::AppHandle;
use url::Url;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AiAnalysisDto {
    pub title: Option<String>,
    pub category: Option<String>,
    pub tags: Vec<String>,
    #[serde(rename = "abstract")]
    pub abstract_text: Option<String>,
    pub ocr_text: Option<String>,
}

fn normalize_base_url(raw: &str) -> String {
    raw.trim().trim_end_matches('/').to_string()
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
    // Case-insensitive removal of <think>...</think> blocks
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
    let key = api_key.trim();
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

    let base = normalize_base_url(&cfg.base_url);
    if base.is_empty() {
        return Err("请先在设置中填写 AI API Base URL".to_string());
    }
    let model = cfg.model.trim().to_string();
    if model.is_empty() {
        return Err("请先在设置中选择或填写视觉模型名称".to_string());
    }
    let key = cfg.api_key.trim().to_string();
    if key.is_empty() && !is_localhost_url(&base) {
        return Err("请先在设置中填写 AI API Key".to_string());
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

    let payload = json!({
        "model": model,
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

    let client = build_ai_client()?;
    let mut req = client
        .post(format!("{base}/chat/completions"))
        .header(CONTENT_TYPE, "application/json");
    if !key.is_empty() {
        req = req.header(AUTHORIZATION, format!("Bearer {key}"));
    }

    let resp = req
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("调用视觉 AI 接口失败: {e}"))?;

    let status = resp.status();
    if !status.is_success() {
        let body = resp.text().await.unwrap_or_default();
        let low = body.to_ascii_lowercase();
        if status.as_u16() == 401 || status.as_u16() == 403 {
            return Err("AI API Key 无效或无权限（HTTP 401/403）".to_string());
        }
        if (status.as_u16() == 400 || status.as_u16() == 422)
            && (low.contains("image_url")
                || low.contains("vision")
                || low.contains("multimodal")
                || low.contains("content")
                || low.contains("image"))
        {
            return Err(
                "当前所选模型可能不支持视觉识图，请点击「拉取可用模型」切换支持 Vision / VL 的多模态模型"
                    .to_string(),
            );
        }
        let preview: String = body.chars().take(180).collect();
        return Err(format!("AI 接口返回错误 (HTTP {status}): {preview}"));
    }

    let json_resp: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("解析 AI 接口响应失败: {e}"))?;

    let msg = &json_resp["choices"][0]["message"];
    let raw_text =
        extract_message_text(msg).ok_or("模型返回内容为空，请重试或切换其他模型".to_string())?;
    let parsed = extract_json_object(&raw_text)?;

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

    Ok(AiAnalysisDto {
        title,
        category,
        tags,
        abstract_text,
        ocr_text,
    })
}
