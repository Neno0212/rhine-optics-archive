//! SQLite keeps only metadata. A local source is an opaque content ID, never a user path.
use crate::storage;
use base64::{engine::general_purpose::STANDARD, Engine};
use rusqlite::{params, Connection, Transaction};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{fs, io::Cursor, path::Path};
use tauri::AppHandle;

type Result<T> = std::result::Result<T, String>;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
const PREFIX: &str = "vault:";

pub(crate) fn key(source: &str) -> Result<&str> {
    source
        .strip_prefix(PREFIX)
        .filter(|s| s.len() == 64 && s.bytes().all(|c| c.is_ascii_hexdigit()))
        .ok_or_else(|| "无效的影像标识".into())
}

fn write_asset(root: &Path, dir: &str, id: &str, bytes: &[u8]) -> Result<()> {
    let folder = root.join(dir);
    fs::create_dir_all(&folder).map_err(err)?;
    let path = folder.join(id);
    if path.is_file() {
        return Ok(());
    }
    let mut temp = tempfile::NamedTempFile::new_in(folder).map_err(err)?;
    std::io::Write::write_all(&mut temp, bytes).map_err(err)?;
    temp.as_file().sync_all().map_err(err)?;
    if let Err(e) = temp.persist_noclobber(&path) {
        if !path.is_file() {
            return Err(err(e));
        }
    }
    Ok(())
}

fn store(root: &Path, bytes: &[u8]) -> Result<String> {
    if bytes.is_empty() {
        return Err("影像内容为空".into());
    }
    let id = Sha256::digest(bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect::<String>();
    write_asset(root, "originals", &id, bytes)?;
    Ok(format!("{PREFIX}{id}"))
}

fn save(
    tx: &Transaction,
    root: &Path,
    changes: Vec<Value>,
    order: Option<Vec<String>>,
) -> Result<()> {
    let mut put = tx
        .prepare(
            "INSERT INTO photos(id,record) VALUES(?1,?2)
        ON CONFLICT(id) DO UPDATE SET record=excluded.record",
        )
        .map_err(err)?;
    for mut r in changes {
        let source = r["source"].as_str().ok_or("缺少图片来源")?;
        if source.starts_with("data:") && !source.starts_with("data:image/svg+xml;charset=utf-8,") {
            let (header, body) = source.split_once(',').ok_or("损坏的图片数据")?;
            if !header.starts_with("data:image/") || !header.ends_with(";base64") {
                return Err("不支持的内嵌图片".into());
            }
            let bytes = STANDARD.decode(body).map_err(err)?;
            r["source"] = store(root, &bytes)?.into();
        } else if source.starts_with(PREFIX) {
            if !root.join("originals").join(key(source)?).is_file() {
                return Err("本机影像文件缺失".into());
            }
        }
        let id = r["id"]
            .as_str()
            .filter(|s| !s.is_empty())
            .ok_or("缺少档案编号")?;
        put.execute(params![id, r.to_string()]).map_err(err)?;
    }
    if let Some(ids) = order {
        tx.execute_batch("DELETE FROM positions;").map_err(err)?;
        let mut insert = tx
            .prepare("INSERT INTO positions(id) VALUES(?)")
            .map_err(err)?;
        for id in ids {
            insert.execute([id]).map_err(err)?;
        }
        tx.execute(
            "DELETE FROM photos WHERE id NOT IN (SELECT id FROM positions)",
            [],
        )
        .map_err(err)?;
    }
    Ok(())
}

// Legacy albums can be gigabytes of base64. Parse one photo at a time,
// keeping the marker and every index row in the same transaction.
#[derive(serde::Deserialize)]
struct LegacyId {
    id: String,
}

// Scan only IDs before assigning replacements. A later, valid record may own
// the very next number. Unknown fields (including base64 images) are skipped.
fn last_number(legacy: &Path) -> Result<u64> {
    let file = std::io::BufReader::new(fs::File::open(legacy).map_err(err)?);
    let ids: Vec<LegacyId> = serde_json::from_reader(file).map_err(err)?;
    Ok(ids
        .iter()
        .filter_map(|row| row.id.strip_prefix("X-")?.parse::<u64>().ok())
        .filter(|&n| n <= 9_007_199_254_740_991)
        .max()
        .unwrap_or(0))
}

type Repairs = Vec<(String, String)>;

struct LegacyAlbum<'a, 'db> {
    tx: &'a Transaction<'db>,
    root: &'a Path,
    last: u64,
    repairs: &'a mut Repairs,
}

impl<'de> serde::de::Visitor<'de> for LegacyAlbum<'_, '_> {
    type Value = ();
    fn expecting(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        f.write_str("an array of photo records")
    }
    fn visit_seq<A: serde::de::SeqAccess<'de>>(
        self,
        mut seq: A,
    ) -> std::result::Result<(), A::Error> {
        use serde::de::Error;
        let mut position = self
            .tx
            .prepare("INSERT INTO positions(id) VALUES(?)")
            .map_err(Error::custom)?;
        let mut seen = std::collections::HashSet::new();
        let mut last = self.last;
        while let Some(mut item) = seq.next_element::<Value>()? {
            let mut id = item["id"]
                .as_str()
                .filter(|id| !id.is_empty())
                .ok_or_else(|| A::Error::custom("缺少档案编号"))?
                .to_owned();
            if !seen.insert(id.clone()) {
                last += 1;
                let new_id = format!("X-{last:03}");
                if last > 9_007_199_254_740_991 {
                    return Err(A::Error::custom("档案编号超出安全范围"));
                }
                self.repairs.push((id, new_id.clone()));
                id = new_id;
                item["id"] = Value::String(id.clone());
            }
            save(self.tx, self.root, vec![item], None).map_err(Error::custom)?;
            position.execute([id]).map_err(Error::custom)?;
        }
        Ok(())
    }
}

fn open(root: &Path) -> Result<Connection> {
    open_with_repairs(root, &mut Vec::new())
}

fn open_with_repairs(root: &Path, repairs: &mut Repairs) -> Result<Connection> {
    let mut db = Connection::open(root.join("archive.sqlite")).map_err(err)?;
    db.execute_batch("PRAGMA foreign_keys=ON;").map_err(err)?;
    let version: u32 = db
        .query_row("PRAGMA user_version", [], |r| r.get(0))
        .map_err(err)?;
    if version == 1 {
        return Ok(db);
    }
    if version != 0 {
        return Err("此档案库需要更新版本的客户端".into());
    }
    let tx = db.transaction().map_err(err)?;
    tx.execute_batch("CREATE TABLE photos(id TEXT PRIMARY KEY,record TEXT NOT NULL);
        CREATE TABLE positions(pos INTEGER PRIMARY KEY,id TEXT UNIQUE NOT NULL REFERENCES photos(id));
        PRAGMA user_version=1;").map_err(err)?;
    let legacy = root.join("album.json");
    if legacy.try_exists().map_err(err)? {
        let file = std::io::BufReader::new(fs::File::open(&legacy).map_err(err)?);
        let mut reader = serde_json::Deserializer::from_reader(file);
        serde::Deserializer::deserialize_seq(
            &mut reader,
            LegacyAlbum {
                tx: &tx,
                root,
                last: last_number(&legacy)?,
                repairs,
            },
        )
        .map_err(err)?;
        reader.end().map_err(err)?;
    }
    tx.commit().map_err(err)?;
    Ok(db)
}

pub(crate) fn sources(root: &Path) -> Result<std::collections::HashSet<String>> {
    let db = open(root)?;
    let mut query = db
        .prepare("SELECT json_extract(record,'$.source') FROM photos")
        .map_err(err)?;
    let rows = query.query_map([], |row| row.get(0)).map_err(err)?;
    rows.collect::<rusqlite::Result<_>>().map_err(err)
}

#[cfg(test)]
fn load(root: &Path) -> Result<Vec<Value>> {
    load_album(root).map(|album| album.records)
}

#[derive(serde::Serialize)]
pub struct Album {
    records: Vec<Value>,
    repairs: Repairs,
}

fn load_album(root: &Path) -> Result<Album> {
    let mut repairs = Vec::new();
    let db = open_with_repairs(root, &mut repairs)?;
    let mut query = db
        .prepare("SELECT record FROM positions JOIN photos USING(id) ORDER BY pos")
        .map_err(err)?;
    let rows = query
        .query_map([], |r| r.get::<_, String>(0))
        .map_err(err)?;
    let records = rows
        .map(|row| serde_json::from_str(&row.map_err(err)?).map_err(err))
        .collect::<Result<_>>()?;
    Ok(Album { records, repairs })
}

#[tauri::command]
pub async fn album_load(app: AppHandle) -> Result<Album> {
    let root = storage::app_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || load_album(&root))
        .await
        .map_err(err)?
}

#[tauri::command]
pub async fn album_save(
    app: AppHandle,
    changes: Vec<Value>,
    order: Option<Vec<String>>,
) -> Result<()> {
    let root = storage::app_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut db = open(&root)?;
        let tx = db.transaction().map_err(err)?;
        save(&tx, &root, changes, order)?;
        tx.commit().map_err(err)
    })
    .await
    .map_err(err)?
}

#[tauri::command]
pub fn vault_store(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<String> {
    match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes) => store(&storage::app_dir(&app)?, bytes),
        _ => Err("需要二进制图片".into()),
    }
}

fn thumbnail(bytes: &[u8]) -> Result<Vec<u8>> {
    let mut reader = image::ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .map_err(err)?;
    let mut limits = image::Limits::default();
    limits.max_alloc = Some(256 * 1024 * 1024);
    reader.limits(limits);
    let mut img = reader.decode().map_err(err)?;
    if img.width() > 480 || img.height() > 480 {
        img = img.thumbnail(480, 480);
    }
    let mut out = Cursor::new(Vec::new());
    img.to_rgb8()
        .write_to(&mut out, image::ImageFormat::Jpeg)
        .map_err(err)?;
    Ok(out.into_inner())
}

#[tauri::command]
pub async fn vault_read(app: AppHandle, source: String, small: bool) -> Result<String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = storage::app_dir(&app)?;
        let local = source.starts_with(PREFIX);
        let id = if local {
            key(&source)?.to_owned()
        } else {
            storage::cache_key(&source)
        };
        let data =
            |mime: &str, bytes: &[u8]| format!("data:{mime};base64,{}", STANDARD.encode(bytes));
        if small {
            if let Ok(raw) = fs::read(root.join("thumbnails").join(&id)) {
                return Ok(data("image/jpeg", &raw));
            }
        }
        let (mime, bytes) = if local {
            let bytes = fs::read(root.join("originals").join(&id)).map_err(err)?;
            let mime = image::guess_format(&bytes)
                .map(|f| f.to_mime_type())
                .unwrap_or("application/octet-stream");
            (mime.to_string(), bytes)
        } else {
            storage::cache_load_image(&app, &source).ok_or("无本机副本")?
        };
        if small {
            if let Ok(thumb) = thumbnail(&bytes) {
                let _ = write_asset(&root, "thumbnails", &id, &thumb);
                return Ok(data("image/jpeg", &thumb));
            }
        }
        Ok(data(&mime, &bytes))
    })
    .await
    .map_err(err)?
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn migration_is_ordered_idempotent_and_preserves_source() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let legacy = json!([{"id":"X-2","source":"data:image/png;base64,YWJj"},{"id":"X-1","source":"data:image/svg+xml;charset=utf-8,%3Csvg%2F%3E","isDemo":true}]);
        fs::write(root.join("album.json"), legacy.to_string()).unwrap();
        let mut items = load(root).unwrap();
        let id = key(items[0]["source"].as_str().unwrap()).unwrap();
        assert_eq!(fs::read(root.join("originals").join(id)).unwrap(), b"abc");
        assert_eq!(items[1], legacy[1]);
        assert_eq!(
            fs::read_to_string(root.join("album.json")).unwrap(),
            legacy.to_string()
        );
        items[0]["title"] = json!("更新");
        let mut db = open(root).unwrap();
        let tx = db.transaction().unwrap();
        save(&tx, root, vec![items[0].clone()], None).unwrap();
        tx.commit().unwrap();
        assert_eq!(load(root).unwrap(), items);
        let tx = db.transaction().unwrap();
        save(&tx, root, vec![], Some(vec!["X-1".into()])).unwrap();
        tx.commit().unwrap();
        assert_eq!(load(root).unwrap(), vec![legacy[1].clone()]);
    }
    #[test]
    fn duplicate_legacy_ids_keep_every_record_and_reserve_later_ids() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let mut legacy = json!([
            {"id":"X-022","source":"https://example.org/first"},
            {"id":"X-022","source":"data:image/png;base64,YWJj","title":"second"},
            {"id":"X-023","source":"https://example.org/later"},
            {"id":"X-022","source":"https://example.org/third"},
            {"id":"X-023","source":"https://example.org/later"}
        ]);
        let original = legacy.to_string();
        fs::write(root.join("album.json"), &original).unwrap();
        let album = load_album(root).unwrap();
        assert_eq!(
            json!(album.repairs),
            json!([["X-022", "X-024"], ["X-022", "X-025"], ["X-023", "X-026"]])
        );
        assert!(load_album(root).unwrap().repairs.is_empty());
        let items = album.records;
        let content = key(items[1]["source"].as_str().unwrap()).unwrap();
        assert_eq!(
            fs::read(root.join("originals").join(content)).unwrap(),
            b"abc"
        );
        legacy[1]["source"] = items[1]["source"].clone();
        legacy[1]["id"] = json!("X-024");
        legacy[3]["id"] = json!("X-025");
        legacy[4]["id"] = json!("X-026");
        assert_eq!(json!(items), legacy);
        assert_eq!(load(root).unwrap(), items);
        assert_eq!(
            fs::read_to_string(root.join("album.json")).unwrap(),
            original
        );
    }

    #[test]
    fn generated_preview_is_bounded_and_original_is_shared() {
        let dir = tempfile::tempdir().unwrap();
        let mut png = Cursor::new(Vec::new());
        image::DynamicImage::new_rgb8(960, 320)
            .write_to(&mut png, image::ImageFormat::Png)
            .unwrap();
        let bytes = png.into_inner();
        let source = store(dir.path(), &bytes).unwrap();
        assert_eq!(source, store(dir.path(), &bytes).unwrap());
        assert_eq!(
            fs::read_dir(dir.path().join("originals")).unwrap().count(),
            1
        );
        let thumb = image::load_from_memory(&thumbnail(&bytes).unwrap()).unwrap();
        assert_eq!((thumb.width(), thumb.height()), (480, 160));
        let mut db = open(dir.path()).unwrap();
        let tx = db.transaction().unwrap();
        save(
            &tx,
            dir.path(),
            vec![
                json!({"id":"a","source":source}),
                json!({"id":"b","source":source}),
            ],
            Some(vec!["a".into(), "b".into()]),
        )
        .unwrap();
        tx.commit().unwrap();
        let tx = db.transaction().unwrap();
        save(&tx, dir.path(), vec![], Some(vec!["b".into()])).unwrap();
        tx.commit().unwrap();
        assert!(sources(dir.path()).unwrap().contains(&source));
    }
    #[test]
    fn ten_thousand_metadata_rows_and_one_edit() {
        let dir = tempfile::tempdir().unwrap();
        let ids: Vec<_> = (0..10000).map(|n| format!("X-{n}")).collect();
        let records: Vec<_> = ids
            .iter()
            .map(|id| json!({"id":id,"source":format!("https://example.org/{id}.jpg")}))
            .collect();
        let mut db = open(dir.path()).unwrap();
        let tx = db.transaction().unwrap();
        save(&tx, dir.path(), records, Some(ids)).unwrap();
        tx.commit().unwrap();
        let tx = db.transaction().unwrap();
        save(
            &tx,
            dir.path(),
            vec![json!({"id":"X-123","source":"https://example.org/X-123.jpg","title":"edited"})],
            None,
        )
        .unwrap();
        tx.commit().unwrap();
        assert_eq!(db.changes(), 1);
        let loaded = load(dir.path()).unwrap();
        assert_eq!(loaded.len(), 10000);
        assert_eq!(loaded[123]["title"], "edited");
        assert_eq!(loaded[9999]["id"], "X-9999");
    }

    #[test]
    fn failed_migration_can_retry_and_rejects_invalid_sources() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("album.json");
        fs::write(
            &path,
            r#"[{"id":"ok","source":"https://example.org/photo"},{"id":"bad","source":"data:image/png;base64,??"}]"#,
        )
        .unwrap();
        assert!(load(dir.path()).is_err());
        fs::write(path, "[]").unwrap();
        assert!(load(dir.path()).unwrap().is_empty());
        assert!(key("vault:../auth.json").is_err());
    }
}
