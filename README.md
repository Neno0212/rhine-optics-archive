<p align="center">
  <strong>简体中文</strong> ·
  <a href="README.en.md">English</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.zh-TW.md">繁體中文</a>
</p>

# RHINE OPTICS ARCHIVE · 莱茵光学影像档案库

一款受《明日方舟》特别映像「莱茵生命：访问」启发、面向 **macOS** 和 **Windows x64（预览版）** 的三维私人视觉档案库与 **B 站图床**桌面客户端。

> **开源致敬（MIT License）**：本项目的三维物理渲染引擎、透明磨砂亚克力档案盒模型（`.glb`）、工作室光照与同步解密动效基于 [LBEILC/RhineLabUI](https://github.com/LBEILC/RhineLabUI)（MIT）深度改造，UI 纸色规范与相册交互参考 [Rhine-Music-Database](https://github.com/Rhine-Music-Database/Rhine-Music-Database)（MIT）。完整版权与许可声明见 [LICENSE](LICENSE) 与 [NOTICE.md](NOTICE.md)。

## v0.1.11 功能与升级说明

**旧相册编号冲突**　如果 v0.1.8 首次升级出现 `UNIQUE constraint failed: positions.id`，备份后直接升级即可。请保留原始 JSON 和数据库。每组第一条保留编号，其余从现有最大编号之后依次分配，顺序不变。原编号已收藏时，整组均保留收藏。已成功迁移的相册不会重新编号。

**相册目录**　点击「筛选」查看色系和标签，点击「选择」批量管理。底部的「相册管理」直接进入「相册与备份」，返回时保留搜索、筛选和批量选择。鼠标悬停或键盘聚焦可显示图片操作。

**终端设置**　点击主屏右上角的齿轮，或按 `Cmd/Ctrl + ,`。登录和上传偏好在「账号与上传」，分类与备份在「相册与备份」，模型和队列在「AI 解析」。配色、音量和渲染分别在「外观与声音」和「动效与画质」。

**画面密度**　拖动相册右下角的滑杆，或点击两端的网格图标，切换「总览 / 紧凑 / 标准 / 大图」。向左缩小缩略图，向右放大。鼠标停在图片区域时也可以用 `Ctrl` 或 `Cmd` 加滚轮调节。相册和收藏共用该偏好，重启后保留。总览隐藏文字，紧凑只显示标题，标准和大图在宽窗口下同时显示标题与编号。

按 **O** 或点击「光学观测台」查看私人影像统计。选择色系、轨道或标签即可打开对应的相册目录。统计排除内置演示图，影像总体积按每条记录的文件大小合计，不代表实际磁盘占用。

![光学观测台，使用 42 条模拟档案](docs/observatory-ui.png)

![相册目录，使用内置示例图片的 macOS WebKit 测试窗口](docs/catalog-ui.png)

[查看深色模式下的总览档](docs/overview-ui.png)

**macOS 菜单栏**　默认关闭。在「终端设置 → 账号与上传」中开启「菜单栏快速上传」后，从双环图标选择「上传剪贴板图片」或「选择图片上传」。登录 B 站后沿用图床上传流程，自动复制本批首条成功上传的直链。未登录时仅归档至本机。启用自动 AI 解析后，本机归档的图片也会按现有设置进入解析队列。全局剪贴板上传快捷键 **⌘⇧U** 需在菜单中手动启用，本次运行内有效。功能开启时，关闭主窗口后可从菜单栏重新打开，选择「退出 Rhine Optics」完全退出。

**首次升级**　先退出旧版。桌面端首次启动将旧版 `album.json` 逐条迁移到 `archive.sqlite`，保留旧文件。迁移失败时会停止加载，修复后可重试。迁移后新增和修改的记录只写入 SQLite，旧版看不到这些变化。请勿同时运行两版客户端。

- `originals/` 存放本机归档的图片，`thumbnails/` 存放按需生成的缩略图，原有图床缓存仍在 `cache/`。旧版已压缩过的图片只能恢复当时保存的版本。
- 导出 JSON 时会重新嵌入本地图片，图床记录保留外链。JSON 不包含图床缓存、收藏和自定义轨道设置。导入会替换当前记录。浏览器预览继续使用 IndexedDB。
- Windows 预览配置使用系统标题栏、托盘和 NSIS。可在 Windows 上运行 `npm ci`、`npm run tauri build -- --bundles nsis`。在窗口内按 `Ctrl+V` 贴图、`Ctrl+O` 选择图片、`Ctrl+K` 搜索。
- 推送到 `feat/optical-vault` 会触发 GitHub Actions 的 **Windows preview**。工作流运行存储测试，安装并启动预览版，再用独立的 WebView2 测试程序检查旧相册迁移、观测台筛选、本机导入和重启后的收藏。可在运行结果的 Artifacts 中下载安装包和 `Windows-UI` 窗口截图。调试端口仅在测试程序中启用。只有桌面发布流程会将两端的安装包一起发布到 Release。托盘交互、图床上传和显卡性能仍需实机验证。

## 核心特性

- **原汁原味 Three.js 真 3D 物理渲染**：直接复用高精度 Blender 导出亚克力盒模型、PBR 物理磨砂透射材质、工作室环境光与景深雾效；每张相册图片装裱在真实透明亚克力盒内部，支持对角线合拢 + 盖板自上而下褪雾 + 正文黑条退散解密，以及 **360° 拆解模型查看**。
- **零服务器 · 各自独立的 B 站图床**：
  - 基于 **Tauri v2（Rust）** 底层直接对接 B 站官方二维码扫码登录接口（亦支持手动粘贴 Cookie）。
  - 采用长期存活的 `member.bilibili.com/x/vu/web/cover/up`（`/bfs/archive/`）主通道 + `openplatform` 备用通道，第三方链接的可用性以平台实际服务为准。
  - 凭证保存在各自电脑的用户目录中（macOS 文件权限为 `0600`），相册索引完全隔离，不依赖公共服务器、不连坐他人账号。
  - **本机磁盘原图缓存 + 防 403 代理**：上传后自动在本地 `cache/` 留存副本，已有本机缓存的图片可离线浏览。
- **高效相册管理与极速传图**：
  - 窗口任意位置**拖拽图片**、`Cmd+V` 粘贴剪贴板截图、或按 `U` / `Cmd+O` 选择本地文件即刻上传。
  - 可视化「相册目录」浮层（`/` 或 `Cmd+K`）支持卡片右上角一键 **收藏** / **删除**，以及**批量管理模式**（多选批量移动分类、批量收藏、批量删除并同步清理本地缓存）。
  - 支持在「终端设置 → 相册与备份」（`Cmd+,`）中**自由重命名 5 个相册分类**，并支持 JSON 备份导出/导入。
  - 详情页内置 **2×2 复制矩阵**：一键复制「B 站原始直链」「Markdown」「防裂图 HTML (`no-referrer`)」「自定义代理外链」。
- **光学 AI 引擎（可选 · 低 RPM 防中断架构）**：
  - 兼容 **AMD Radeon Cloud (Token Factory)**、**NVIDIA NIM** 与任意 OpenAI 多模态接口（支持一键拉取可用模型并自动置顶 VL / Vision 视觉模型），参考自 `bilisub-ai`；API Key 保存在本机用户目录中（macOS 文件权限为 `0600`）。
  - **专为低 RPM 接口优化**：上传与 AI 解析完全解耦，内置后台匀速队列（默认 5 RPM 可调）、`429` / `5xx` 自动读 `Retry-After` 指数退避重试、**多 Key 换行轮询**、以及 **主/备线路自动故障转移**（例如主线 AMD → 备线 NVIDIA NIM 或本机 Ollama 零限流兜底）。
  - **断点续跑**：每张照片独立记录解析状态（待解析 / 已完成 / 失败），中途断网或用完额度后可随时点「✦ 续跑未解析」无缝续跑，不重复消耗额度。
  - 支持自动生成中文标题、标签、光学观测备注、图内 OCR 文字提取并自动归入 5 条自定义 **3D 轨道**；搭配上传前本地 `dHash` 指纹去重与纯本地 3 色光谱色系筛选。
- **macOS 原生体验优化**：
  - 沉浸式 Overlay 透明标题栏、苹果标准超椭圆应用图标、标准 `Cmd+,` / `Cmd+O` / `Cmd+K` / `Cmd+W` 快捷键。
  - 窗口切后台或弹窗打开时自动节流 3D 渲染以节省电量与 GPU 占用。

## 下载与安装

在 **[GitHub Releases](https://github.com/Neno0212/rhine-optics-archive/releases/latest)** 中选择对应的安装包。可用同一版本的 `SHA256SUMS.txt` 校验下载文件。

- **macOS 12 及以上**　下载 `Rhine-Optics-Archive-macOS-Universal.dmg`，打开后将应用拖入「应用程序」。支持 Apple Silicon 和 Intel，使用本地签名，未经 Apple 公证。
- **Windows x64 预览版**　下载 `Rhine-Optics-Archive-Windows-x64-Preview.exe` 并运行安装程序。此预览包未签名。

升级前请完全退出旧版并备份应用数据目录。macOS 位于 `~/Library/Application Support/com.rhineoptics.archive/`，Windows 位于 `%APPDATA%\com.rhineoptics.archive\`。请妥善保管含有登录凭证的备份。

## 快捷键一览

下表列出 macOS 键位。Windows 预览版将 `Cmd` 换为 `Ctrl`，全局快捷键在托盘菜单中启用。

| 快捷键 | 功能 |
| :--- | :--- |
| `←` / `→` | 切换相册列（支持在设置中自定义分类名） |
| `↑` / `↓` | 切换当前相册列的前后照片 |
| `Enter` | 抽出实体盒并触发同步解密详情页 |
| `O` | 打开光学观测台 |
| `Cmd + Shift + U` | 菜单栏启用后，全局上传剪贴板图片 |
| `U` / `Cmd + O` | 选择本地图片上传归档 |
| `Cmd + V` | 直接上传剪贴板截图或图片 |
| `/` / `Cmd + K` | 打开可视化「相册目录」画廊浮层（含快捷编辑与批量管理） |
| `,` / `Cmd + ,` | 打开「终端设置」面板 |
| `Esc` / `Cmd + W` | 关闭弹层或返回 3D 阵列 |

## 本地开发与构建

```bash
npm install
npm run dev          # 网页端 3D 预览
npm run tauri dev    # macOS 桌面端完整调试（含 B 站扫码与上传）
npm run tauri build  # 打包本地 macOS .dmg 安装包
```
