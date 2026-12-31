<p align="center">
  <a href="README.md">简体中文</a> ·
  <a href="README.en.md">English</a> ·
  <a href="README.ja.md">日本語</a> ·
  <strong>繁體中文</strong>
</p>

# RHINE OPTICS ARCHIVE · 萊茵光學影像檔案庫

一款受《明日方舟》特別映像「萊茵生命：訪問」啟發，適用於 **macOS** 與 **Windows x64（預覽版）** 的三維私人影像檔案庫與 B 站圖床桌面用戶端。

> **開源致敬（MIT License）**：本專案的三維物理渲染引擎、透明磨砂壓克力檔案盒模型（`.glb`）、工作室光照與同步解密動效基於 [LBEILC/RhineLabUI](https://github.com/LBEILC/RhineLabUI)（MIT）深度改造，UI 紙色規範與相簿互動參考 [Rhine-Music-Database](https://github.com/Rhine-Music-Database/Rhine-Music-Database)（MIT）。完整版權與授權聲明請見 [LICENSE](LICENSE) 與 [NOTICE.md](NOTICE.md)。

## 核心特色

- **原汁原味 Three.js 真 3D 物理渲染**：高精度磨砂壓克力盒模型、PBR 物理透射材質、工作室環境光與景深霧效；每張相片裝裱於壓克力盒內部，支援同步褪霧解密與 **360° 拆解模型檢視**。
- **零伺服器 · 各自獨立的永久 B 站圖床**：
  - 基於 **Tauri v2（Rust）** 直接對接 B 站官方 QR Code 掃碼登入介面（亦支援手動貼上 Cookie）。
  - 採用長期存活的 `member.bilibili.com/x/vu/web/cover/up`（`/bfs/archive/`）主通道與 `openplatform` 備用通道，徹底避免草稿圖被自動清理。
  - 憑證以 `0600` 權限儲存於本機目錄，每位使用者的相簿完全隔離。
  - **本機磁碟原圖快取 + 防 403 代理**：上傳後同步於本機 `cache/` 留存副本，離線可瀏覽、0 延遲秒開。
- **高效相簿管理與極速傳圖**：
  - 視窗任意位置**拖曳圖片**、`Cmd+V` 貼上截圖，或按 `U` / `Cmd+O` 選取檔案即刻上傳。
  - 視覺化「相簿目錄」（`/` 或 `Cmd+K`）支援卡片右上角一鍵 **收藏** / **刪除**，以及**批次管理模式**（多選批次移動分類、批次收藏、批次刪除並同步清除本機快取）。
  - 支援在「帳號設定」（`Cmd+,`）中**自訂 5 個相簿分類名稱**，並提供 JSON 備份匯出／匯入。
  - 詳情頁內建 **2×2 複製矩陣**：一鍵複製原始直連、Markdown、防破圖 HTML (`no-referrer`) 與自訂代理外連。
- **光學 AI 引擎（可選 · 低 RPM 防中斷架構）**：
  - 相容 **AMD Radeon Cloud (Token Factory)**、**NVIDIA NIM** 與任意 OpenAI 多模態介面（支援一鍵拉取可用模型並自動置頂 VL / Vision 視覺模型），API Key 以 `0600` 權限僅儲存於本機。
  - **專為低 RPM 介面最佳化**：上傳與 AI 解析完全解耦，內建背景勻速佇列（預設 5 RPM 可調）、`429` / `5xx` 自動讀 `Retry-After` 指數退避重試、**多 Key 換行輪詢**、**主／備線路自動容錯切換**（如 AMD → NVIDIA NIM 或本機 Ollama 零限流備援），以及每張相片獨立記錄狀態的**斷點續跑**。
  - 支援自動標題、標籤、OCR 文字檢索與 **3D 軌道自動分流**，並搭配上傳前本機 `dHash` 指紋去重與 3 色光譜色系篩選。
- **macOS 原生體驗最佳化**：
  - 沉浸式 Overlay 透明標題列、Apple 標準超橢圓圖示、原生快速鍵（`Cmd+,` / `Cmd+O` / `Cmd+K` / `Cmd+W`），以及切至背景或開啟彈窗時的自動 GPU 省電節流。

## v0.1.14 的 3D 檔案盒

琥珀色角標標示目前選取的檔案盒。即使調整相簿順序，盒脊紙籤上的檔案編號也會保留。開啟相片時，霧面蓋板由上而下逐漸變得透明，直幅和全景相片都能完整顯示。

![淺色模式下的透明蓋板與內建範例相片](docs/cassette-v0.1.14.png)

## 手把與相簿操作

接上標準對應的手把後，按 X / □ 開啟目錄，按 Y / △ 查看收藏。肩鍵切換分類，扳機鍵調整縮圖大小。在目錄中按 X / □ 可依色系和標籤篩選。點選詳細資料中的色帶即可複製十六進位色碼。

![Rhine Optics Archive](docs/catalog-v0.1.13.png)

## 下載與安裝

請從 [最新版本](https://github.com/Neno0212/rhine-optics-archive/releases/latest) 下載安裝檔，並使用 `SHA256SUMS.txt` 核對雜湊值。更新前請先備份並完全退出舊版。macOS 12 以上版本支援 Apple Silicon 與 Intel，採用本機簽章，未經 Apple 公證。Windows 預覽版未簽章，快速鍵請將 Cmd 換成 Ctrl。

- **macOS Universal** — `Rhine-Optics-Archive-macOS-Universal.dmg`
- **Windows x64 Preview** — `Rhine-Optics-Archive-Windows-x64-Preview.exe`

應用程式資料夾位於 macOS 的 `~/Library/Application Support/com.rhineoptics.archive/` 或 Windows 的 `%APPDATA%\com.rhineoptics.archive\`。備份可能包含登入憑證，請妥善保管。

若 macOS 顯示警告，請先核對下載來源與雜湊值，再參閱 [Apple 的說明](https://support.apple.com/zh-tw/guide/mac-help/mh40616/mac)。

## 快速鍵一覽

| 快速鍵 | 功能 |
| :--- | :--- |
| `←` / `→` | 切換相簿列（可於設定中自訂分類名稱） |
| `↑` / `↓` | 切換前後相片 |
| `Enter` | 抽出檔案盒並開啟解密詳情頁 |
| `U` / `Cmd + O` | 選取本機圖片上傳歸檔 |
| `Cmd + V` | 直接上傳剪貼簿截圖或圖片 |
| `/` / `Cmd + K` | 開啟視覺化「相簿目錄」（含快捷操作與批次管理） |
| `,` / `Cmd + ,` | 開啟「帳號設定」面板 |
| `Esc` / `Cmd + W` | 關閉彈窗或返回 3D 陣列 |

## 本機開發與建置

```bash
npm install
npm run dev          # 網頁端 3D 預覽
npm run tauri dev    # macOS 桌面端完整除錯
npm run tauri build  # 打包 macOS .dmg 安裝檔
```
