<p align="center">
  <a href="README.md">简体中文</a> ·
  <strong>English</strong> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.zh-TW.md">繁體中文</a>
</p>

# RHINE OPTICS ARCHIVE

A 3D personal visual archive and Bilibili image hosting client for **macOS** and **Windows x64 (preview)**, inspired by the *Arknights* special animation *Rhine Lab: Access*.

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
  - Visual Catalog (`/` or `Cmd+K`) with one-click card **Favorite** / **Delete** actions and **Bulk Management Mode** (multi-select batch move, batch favorite, and batch delete with automatic local cache cleanup).
  - **Custom Album Categories**: Rename all 5 album columns in Account & Settings (`Cmd+,`), plus one-click JSON backup export/import.
  - **2×2 Copy Matrix** in detail view: Direct URL, Markdown, anti-hotlink HTML (`referrerpolicy="no-referrer"`), and custom proxy URL.
- **Optical AI Engine (Optional · Low-RPM Resilient Queue)**:
  - OpenAI-compatible Vision AI presets for **AMD Radeon Cloud (Token Factory)**, **NVIDIA NIM**, and custom endpoints (including local Ollama), with one-click model discovery prioritizing VL/Vision models. API keys are saved strictly locally with `0600` permissions.
  - **Built for Low-RPM APIs**: Decouples upload from AI analysis via a background RPM-paced queue (default 5 RPM, configurable), automatic `429`/`5xx` `Retry-After` exponential backoff, **multi-key round-robin pooling**, **automatic primary-to-fallback route failover** (e.g., AMD -> NVIDIA NIM or local Ollama), and **per-photo checkpoint resume** (`Resume Unanalyzed`).
  - Automatic Chinese title, tags, optical notes, **OCR text extraction**, and **3D track routing**, paired with offline `dHash` deduplication and 3-swatch color spectrum filtering.
- **macOS Native Polish**:
  - Borderless Overlay titlebar, Apple-spec squircle app icon, native shortcuts (`Cmd+,`, `Cmd+O`, `Cmd+K`, `Cmd+W`), and automatic 3D GPU throttling when unfocused or behind modals.

## 3D archive cases in v0.1.14

An amber tab marks the selected case. Its spine label keeps the same ID when you reorder an album. Open a photo to watch the frosted cover clear from top to bottom. Portraits and panoramas fit inside the frame without cropping.

![A photo under the clear cover in light mode](docs/cassette-v0.1.14.png)

## Gamepad navigation and gallery controls

With a standard-mapped controller, press X / □ to open the catalog or Y / △ for favorites. Use the shoulder buttons to switch categories and the triggers to change thumbnail size. Press X / □ in the catalog to filter by color and tag. Select a color in the detail view to copy its hex value.

![Rhine Optics Archive](docs/catalog-v0.1.13.png)

## Download and installation

[Download the latest release](https://github.com/Neno0212/rhine-optics-archive/releases/latest) and verify the installer against `SHA256SUMS.txt`. Back up your data and quit the previous version before upgrading. The macOS 12+ build supports Apple Silicon and Intel and uses an ad hoc signature without Apple notarization. The Windows preview is unsigned. Use Ctrl in place of Cmd on Windows.

- **macOS Universal** — `Rhine-Optics-Archive-macOS-Universal.dmg`
- **Windows x64 Preview** — `Rhine-Optics-Archive-Windows-x64-Preview.exe`

Quit the previous version and back up the application data directory. On macOS, use `~/Library/Application Support/com.rhineoptics.archive/`. On Windows, use `%APPDATA%\com.rhineoptics.archive\`. Keep backups private because the directory may contain credentials.

If macOS displays a warning, verify the download source and checksum before consulting [Apple’s guidance for opening an app](https://support.apple.com/guide/mac-help/mh40616/mac).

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
