# RHINE OPTICS ARCHIVE · 莱茵光学影像档案库

一款受《明日方舟》特别映像「莱茵生命：访问」启发、面向 **macOS** 的三维私人视觉档案库与 **B 站图床**桌面客户端。

> **开源致敬（MIT License）**：本项目的三维物理渲染引擎、透明磨砂亚克力档案盒模型（`.glb`）、工作室光照与同步解密动效基于 [LBEILC/RhineLabUI](https://github.com/LBEILC/RhineLabUI)（MIT）深度改造，UI 纸色规范与相册交互参考 [Rhine-Music-Database](https://github.com/Rhine-Music-Database/Rhine-Music-Database)（MIT）。完整版权与许可声明见 [LICENSE](LICENSE) 与 [NOTICE.md](NOTICE.md)。

## 核心特性

- **原汁原味 Three.js 真 3D 物理渲染**：直接复用高精度 Blender 导出亚克力盒模型、PBR 物理磨砂透射材质、工作室环境光与景深雾效；每张相册图片装裱在真实透明亚克力盒内部，支持对角线合拢 + 盖板自上而下褪雾 + 正文黑条退散解密，以及 **360° 拆解模型查看**。
- **零服务器 · 各自独立的 B 站图床**：
  - 基于 **Tauri v2（Rust）** 底层直接对接 B 站官方二维码扫码登录接口（亦支持手动粘贴 Cookie）。
  - 凭证以 `0600` 权限保存在各自电脑的本机目录中，相册索引完全隔离，不依赖公共服务器、不连坐他人账号。
  - Rust 原生防盗链代理自动补 `Referer`，软件内浏览 `i0.hdslb.com` 图片 100% 不 403 裂图。
- **极速桌面传图体验**：
  - 窗口任意位置**拖拽图片**、`Cmd+V` 粘贴剪贴板截图、或按 `U` 选择本地文件即刻上传。
  - 可选上传前自动压缩转换为 WebP，归档完成自动复制直链。
  - 详情页内置 **2×2 复制矩阵**：一键复制「B 站原始直链」「Markdown」「防裂图 HTML (`no-referrer`)」「自定义代理外链」。
  - 可视化「相册目录」浮层（快捷键 `/`）支持分类筛选、关键词检索与 JSON 备份导出/导入。

## 下载与安装（macOS）

前往本仓库右侧 **[Releases](https://github.com/Neno0212/rhine-optics-archive/releases)** 页面下载通用安装包（Apple Silicon M1/M2/M3/M4 与 Intel Mac 通吃）：

- **macOS Universal**：`Rhine-Optics-Archive-macOS-Universal.dmg`

> **数据持久化说明**：相册索引与登录凭证保存在 macOS 标准目录 `~/Library/Application Support/com.rhineoptics.archive/`，覆盖升级或卸载重装均不会丢失已上传记录。

### 首次打开说明
由于开源小工具未购买商业 Apple Developer 签名证书，首次将 App 拖入「应用程序」后若系统提示无法打开，请在「终端」运行一次：

```bash
xattr -cr "/Applications/Rhine Optics Archive.app"
```

## 快捷键一览

| 快捷键 | 功能 |
| :--- | :--- |
| `←` / `→` | 切换相册列（精选档案 / 插画壁纸 / 摄影记录 / 视觉设计 / 日常切片） |
| `↑` / `↓` | 切换当前相册列的前后照片 |
| `Enter` | 抽出实体盒并触发同步解密详情页 |
| `U` / `Cmd + O` | 选择本地图片上传归档 |
| `Cmd + V` | 直接上传剪贴板截图或图片 |
| `/` / `Cmd + K` | 打开可视化「相册目录」画廊浮层 |
| `,` / `Cmd + ,` | 打开「账号设置」面板 |
| `Esc` / `Cmd + W` | 关闭弹层或返回 3D 阵列 |

## 本地开发与构建

```bash
npm install
npm run dev          # 网页端 3D 预览
npm run tauri dev    # macOS 桌面端完整调试（含 B 站扫码与上传）
npm run tauri build  # 打包本地 macOS .dmg 安装包
```
