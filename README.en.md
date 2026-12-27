<p align="center">
  <a href="README.md">简体中文</a> ·
  <strong>English</strong> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.zh-TW.md">繁體中文</a>
</p>

# RHINE OPTICS ARCHIVE

A **macOS** 3D personal visual archive & **Bilibili image host** desktop client inspired by the *Arknights* special animation *"Rhine Lab: Access"*.

> **Open-Source Attribution (MIT License)**: The 3D physically based rendering engine, frosted acrylic cassette models (`.glb`), studio lighting, and synchronized decryption transitions are adapted from [LBEILC/RhineLabUI](https://github.com/LBEILC/RhineLabUI) (MIT). Paper color tokens and catalog UX draw inspiration from [Rhine-Music-Database](https://github.com/Rhine-Music-Database/Rhine-Music-Database) (MIT). See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md) for full details.

## Key Features

- **Real-Time Three.js 3D Archive**: High-precision frosted acrylic cases with PBR transmission materials, studio lighting, depth-of-field fog, synchronized redaction reveal, and a **360° exploded cassette inspector**.
- **Serverless, Isolated Bilibili Image Hosting**:
  - Powered by **Tauri v2 (Rust)** with official Bilibili QR-code login (plus manual Cookie fallback).
  - Uploads through Bilibili's long-lived `/bfs/archive/` (`member.bilibili.com/x/vu/web/cover/up`) primary endpoint and `openplatform` fallback (for GIFs), avoiding temporary draft cleanup.
  - Credentials are stored locally with `0600` permissions; every user's album is completely private and independent.
  - **Local Disk Cache + Anti-403 Proxy**: Uploaded images are cached locally under `cache/` for instant offline viewing and zero broken thumbnails.
- **Fast Ingestion & Full Album Management**:
  - **Drag & drop** anywhere, paste screenshots via `Cmd+V`, or press `U` / `Cmd+O` to upload with optional WebP conversion.
  - Visual Catalog (`/` or `Cmd+K`) with one-click card **★ Favorite** / **× Delete** actions and **Bulk Management Mode** (multi-select batch move, batch favorite, and batch delete with automatic local cache cleanup).
  - **Custom Album Categories**: Rename all 5 album columns in Account & Settings (`Cmd+,`), plus one-click JSON backup export/import.
  - **2×2 Copy Matrix** in detail view: Direct URL, Markdown, anti-hotlink HTML (`referrerpolicy="no-referrer"`), and custom proxy URL.
- **Optical AI Engine (Optional · Local-First)**:
  - OpenAI-compatible Vision AI presets for **AMD Radeon Cloud (Token Factory)**, **NVIDIA NIM**, and custom endpoints (including local Ollama), with one-click model discovery that prioritizes VL/Vision models. API keys are saved strictly locally with `0600` permissions.
  - Automatic Chinese title, tags, optical notes, **OCR text extraction**, and **automatic 3D track routing** into your custom album columns (on upload, single photo, or batch).
  - **Local Perceptual Hash (`dHash`) Deduplication**: Checks image fingerprints locally before uploading to Bilibili, skipping duplicates and copying the existing direct link instead.
  - **Color Spectrum Extraction & Filtering**: Offline dominant 3-swatch `#RRGGBB` palette extraction (click to copy hex in detail view), color-tone & tag filtering in the Visual Catalog, and OCR search.
- **macOS Native Polish**:
  - Borderless Overlay titlebar, Apple-spec squircle app icon, native shortcuts (`Cmd+,`, `Cmd+O`, `Cmd+K`, `Cmd+W`), and automatic 3D GPU throttling when unfocused or behind modals.

## Download & Installation (macOS)

Grab the Universal macOS installer (supports both **Apple Silicon M1–M4** and **Intel Mac**) from **[Releases](https://github.com/Neno0212/rhine-optics-archive/releases)**:

- **macOS Universal**: `Rhine-Optics-Archive-macOS-Universal.dmg`

> **Data Persistence**: Your album index, local image cache, and credentials live in `~/Library/Application Support/com.rhineoptics.archive/`. Upgrading or reinstalling the `.app` preserves all uploaded records.

### First Launch Note (Unsigned Open-Source Build)
If macOS reports the app cannot be verified on first launch, drag it to `/Applications` and run once in Terminal:

```bash
xattr -cr "/Applications/Rhine Optics Archive.app"
```

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `←` / `→` | Switch album column (customizable in Settings) |
| `↑` / `↓` | Select previous / next photo |
| `Enter` | Extract cassette & open decrypted detail view |
| `U` / `Cmd + O` | Upload local image files |
| `Cmd + V` | Upload image from clipboard |
| `/` / `Cmd + K` | Open Visual Catalog (quick actions & bulk manager) |
| `,` / `Cmd + ,` | Open Account & Settings |
| `Esc` / `Cmd + W` | Close modal or return to 3D archive |

## Local Development

```bash
npm install
npm run dev          # Web 3D preview
npm run tauri dev    # Full macOS desktop dev (with Bilibili QR & upload)
npm run tauri build  # Build macOS .dmg installer
```
