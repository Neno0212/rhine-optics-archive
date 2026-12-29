import { isWindows, pasteShortcut } from "./shortcuts.ts";
import type { PhotoRecord } from "./album-types";

function svgUri(svg: string): string {
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.trim());
}

export const DEMO_RECORDS: PhotoRecord[] = [
  {
    id: "X-001",
    title: "孤星轨道 · 蓝移观测",
    en: "LONE TRAIL ORBITAL 01",
    department: "内置示例 · 本地预览",
    category: "精选档案",
    date: "2026-12-24 14:20",
    lead: "2560 × 1440 · 412 KB",
    clearance: "WEBP",
    abstract:
      `内置视觉示例图。登录 B 站账号后，直接将任意图片拖入窗口或按 ${pasteShortcut} 粘贴截图，即可上传至 B 站图床并封存入你自己的三维光学档案盒。`,
    findings: [
      "支持拖拽任意 PNG / JPG / WebP / GIF 直接归档",
      "上传历史仅保存在本机，朋友各自独立私密",
      "详情页支持一键复制原始直链、Markdown、防裂图 HTML 与代理链接",
    ],
    source: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
      <defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#141C24"/><stop offset="55%" stop-color="#22303B"/><stop offset="100%" stop-color="#0E151B"/></linearGradient></defs>
      <rect width="1200" height="800" fill="url(#g1)"/>
      <circle cx="775" cy="315" r="158" fill="#D5A348"/>
      <circle cx="742" cy="296" r="148" fill="#18222B"/>
      <ellipse cx="600" cy="450" rx="710" ry="132" fill="none" stroke="#F1EFE6" stroke-opacity="0.38" stroke-width="2" transform="rotate(-13 600 450)"/>
      <ellipse cx="600" cy="450" rx="535" ry="96" fill="none" stroke="#D5A348" stroke-opacity="0.72" stroke-width="2.2" stroke-dasharray="14 10" transform="rotate(-13 600 450)"/>
      <circle cx="330" cy="365" r="7" fill="#D5A348"/>
      <path d="M0 610 Q380 515 760 595 T1200 570 L1200 800 L0 800 Z" fill="#0C1116"/>
      <text x="72" y="732" fill="#9AA59E" font-family="monospace" font-size="20" letter-spacing="6">RHINE OPTICS // ORBITAL TELEMETRY 01</text>
    </svg>`),
    width: 2560,
    height: 1440,
    sizeBytes: 421888,
    format: "WEBP",
    tags: ["示例", "孤星", "壁纸"],
    palette: ["#141C24", "#D5A348", "#22303B"],
    colorTone: "amber",
    isDemo: true,
  },
  {
    id: "X-002",
    title: "深空星云 · 望远镜视窗",
    en: "ASTRAL TELESCOPE",
    department: "内置示例 · 本地预览",
    category: "精选档案",
    date: "2026-12-23 22:15",
    lead: "1920 × 1440 · 486 KB",
    clearance: "WEBP",
    abstract:
      "冷蓝色深空星云折射视窗，演示真实 Three.js 磨砂亚克力外壳对高对比图像的物理透射与清晰化过渡效果。",
    findings: [
      "拖拽左侧三维档案盒可微调观察角度",
      "点击 360° 查看文档模型可将照片作为核心光学层拆解展示",
    ],
    source: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
      <defs>
        <radialGradient id="neb" cx="50%" cy="48%" r="46%">
          <stop offset="0%" stop-color="#E0F2FE"/>
          <stop offset="32%" stop-color="#38BDF8"/>
          <stop offset="70%" stop-color="#1E3A5F"/>
          <stop offset="100%" stop-color="#0F172A"/>
        </radialGradient>
      </defs>
      <rect width="1200" height="800" fill="#131C2B"/>
      <circle cx="600" cy="400" r="320" fill="url(#neb)"/>
      <circle cx="600" cy="400" r="320" fill="none" stroke="#E2E8F0" stroke-opacity="0.35" stroke-width="2"/>
      <circle cx="600" cy="400" r="48" fill="#F1EFE6"/>
      <circle cx="600" cy="400" r="18" fill="#1E293B"/>
      <text x="600" y="660" text-anchor="middle" fill="#CBD5E1" font-family="Helvetica, sans-serif" font-size="36" letter-spacing="18">ASTRAL OPTICS</text>
    </svg>`),
    width: 1920,
    height: 1440,
    sizeBytes: 497664,
    format: "WEBP",
    tags: ["示例", "星空", "精选"],
    palette: ["#131C2B", "#38BDF8", "#1E3A5F"],
    colorTone: "blue",
    isDemo: true,
  },
  {
    id: "X-003",
    title: "生态穹顶 · 植物标本 04",
    en: "ECO DOME FLORA 04",
    department: "内置示例 · 本地预览",
    category: "插画壁纸",
    date: "2026-12-22 16:40",
    lead: "1600 × 1600 · 312 KB",
    clearance: "PNG",
    abstract:
      "暖灰绿纸底植物标本插画，与莱茵生命纸色材质体系天然融合。",
    findings: ["浅色纸面与深色轨道信号双主题自适应"],
    source: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
      <rect width="1200" height="800" fill="#E6E7DC"/>
      <g stroke="#222A25" stroke-opacity="0.14" fill="none" stroke-width="1.5">
        <circle cx="600" cy="400" r="270"/><circle cx="600" cy="400" r="175" stroke-dasharray="8 8"/>
        <line x1="600" y1="60" x2="600" y2="740"/><line x1="200" y1="400" x2="1000" y2="400"/>
      </g>
      <path d="M600 630 L600 175" stroke="#222A25" stroke-width="4.5"/>
      <path d="M600 520 C490 500 425 430 418 345 C502 368 564 425 600 485 Z" fill="#4E6E58"/>
      <path d="M600 435 C710 410 778 340 786 255 C698 282 634 345 600 408 Z" fill="#35523E"/>
      <path d="M600 320 C525 300 482 248 482 192 C542 212 582 256 600 298 Z" fill="#6F9476"/>
      <circle cx="600" cy="175" r="24" fill="#D5A348"/>
    </svg>`),
    width: 1600,
    height: 1600,
    sizeBytes: 319488,
    format: "PNG",
    tags: ["示例", "生态科", "插画"],
    palette: ["#E6E7DC", "#4E6E58", "#D5A348"],
    colorTone: "green",
    isDemo: true,
  },
  {
    id: "X-004",
    title: "霓虹雨夜 · 下城区街景",
    en: "NEON RAIN DISTRICT",
    department: "内置示例 · 本地预览",
    category: "插画壁纸",
    date: "2026-12-21 23:05",
    lead: "1920 × 1080 · 540 KB",
    clearance: "WEBP",
    abstract: "冷青与琥珀霓虹倒映在雨后沥青路面上的高对比插画样本。",
    findings: ["在深色主题下视觉对比度极佳"],
    source: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
      <rect width="1200" height="800" fill="#0B1320"/>
      <rect x="130" y="170" width="165" height="440" fill="#131E30"/>
      <rect x="345" y="105" width="210" height="505" fill="#0F1828"/>
      <rect x="610" y="205" width="185" height="405" fill="#162438"/>
      <rect x="845" y="125" width="220" height="485" fill="#111C2D"/>
      <rect x="382" y="165" width="136" height="20" fill="#38BDF8"/>
      <rect x="885" y="185" width="142" height="22" fill="#D5A348"/>
      <rect x="0" y="610" width="1200" height="190" fill="#070C15"/>
      <rect x="382" y="646" width="136" height="8" fill="#38BDF8" opacity="0.45"/>
      <rect x="885" y="660" width="142" height="9" fill="#D5A348" opacity="0.5"/>
    </svg>`),
    width: 1920,
    height: 1080,
    sizeBytes: 552960,
    format: "WEBP",
    tags: ["示例", "插画", "夜景"],
    palette: ["#0B1320", "#38BDF8", "#D5A348"],
    colorTone: "blue",
    isDemo: true,
  },
  {
    id: "X-005",
    title: "京都黄昏 · 路面电车",
    en: "KYOTO DUSK TRAMWAY",
    department: "内置示例 · 本地预览",
    category: "摄影记录",
    date: "2026-12-20 18:12",
    lead: "1600 × 2000 · 512 KB",
    clearance: "JPG",
    abstract: "傍晚六点的逆光路面电车与架空线，柔和暖橙胶片渐变。",
    findings: ["支持批量拖拽旅行照片归档生成外链"],
    source: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
      <defs><linearGradient id="k1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#35465E"/><stop offset="52%" stop-color="#C88B72"/><stop offset="100%" stop-color="#F1D5A5"/></linearGradient></defs>
      <rect width="1200" height="800" fill="url(#k1)"/>
      <circle cx="620" cy="415" r="88" fill="#FAF6EB" opacity="0.92"/>
      <path d="M0 520 L315 440 L570 500 L870 425 L1200 515 L1200 800 L0 800 Z" fill="#2A2D37"/>
      <rect x="390" y="540" width="390" height="135" fill="#3D5947"/>
      <rect x="390" y="606" width="390" height="16" fill="#F1F0E7"/>
      <rect x="428" y="560" width="78" height="32" fill="#F6D78E"/>
      <rect x="532" y="560" width="78" height="32" fill="#F6D78E"/>
      <rect x="636" y="560" width="78" height="32" fill="#F6D78E"/>
    </svg>`),
    width: 1600,
    height: 2000,
    sizeBytes: 524288,
    format: "JPG",
    tags: ["示例", "摄影", "胶片"],
    palette: ["#C88B72", "#35465E", "#F6D78E"],
    colorTone: "red",
    isDemo: true,
  },
  {
    id: "X-006",
    title: "晴海正午 · 白帆切片",
    en: "SUMMER SAIL HORIZON",
    department: "内置示例 · 本地预览",
    category: "摄影记录",
    date: "2026-12-19 11:30",
    lead: "1920 × 1280 · 295 KB",
    clearance: "WEBP",
    abstract: "夏日晴空与清澈海面的高明度摄影样片。",
    findings: ["上传前可勾选自动压缩转 WebP 节省体积"],
    source: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
      <defs><linearGradient id="sn" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#5B8FB9"/><stop offset="100%" stop-color="#DCEBF5"/></linearGradient></defs>
      <rect width="1200" height="480" fill="url(#sn)"/>
      <rect y="480" width="1200" height="320" fill="#2A628F"/>
      <g fill="#FFFFFF" opacity="0.92"><circle cx="330" cy="260" r="68"/><circle cx="418" cy="242" r="88"/><circle cx="504" cy="270" r="62"/></g>
      <path d="M765 480 L825 335 L882 480 Z" fill="#F8F7EE"/>
    </svg>`),
    width: 1920,
    height: 1280,
    sizeBytes: 302080,
    format: "WEBP",
    tags: ["示例", "海边", "摄影"],
    palette: ["#5B8FB9", "#2A628F", "#DCEBF5"],
    colorTone: "blue",
    isDemo: true,
  },
  {
    id: "X-007",
    title: "光学秩序 · 瑞士网格海报",
    en: "SWISS OPTICAL ORDER",
    department: "内置示例 · 本地预览",
    category: "视觉设计",
    date: "2026-12-18 15:20",
    lead: "1400 × 1400 · 204 KB",
    clearance: "PNG",
    abstract: "深墨绿黑与琥珀金的瑞士国际主义几何比例实验。",
    findings: ["适合收藏设计灵感图与配色参考"],
    source: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
      <rect width="1200" height="800" fill="#F4F2EA"/>
      <circle cx="510" cy="380" r="205" fill="#222A25"/>
      <rect x="510" y="175" width="220" height="410" fill="#D5A348"/>
      <circle cx="510" cy="380" r="82" fill="#F4F2EA"/>
      <line x1="130" y1="665" x2="1070" y2="665" stroke="#222A25" stroke-width="4"/>
      <text x="130" y="728" fill="#222A25" font-family="Helvetica, sans-serif" font-weight="700" font-size="38" letter-spacing="6">RHINE OPTICAL STUDY</text>
    </svg>`),
    width: 1400,
    height: 1400,
    sizeBytes: 208896,
    format: "PNG",
    tags: ["示例", "设计", "海报"],
    palette: ["#F4F2EA", "#222A25", "#D5A348"],
    colorTone: "amber",
    isDemo: true,
  },
  {
    id: "X-008",
    title: "双环折射模组 · 工程蓝图",
    en: "DUAL RING OPTICS CORE",
    department: "内置示例 · 本地预览",
    category: "视觉设计",
    date: "2026-12-17 19:50",
    lead: "1800 × 1350 · 264 KB",
    clearance: "WEBP",
    abstract: "致敬莱茵生命双环折射核心的 1:1 平面工程线稿。",
    findings: ["点击模型查看器可观察真实三维双环与盖板"],
    source: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
      <rect width="1200" height="800" fill="#ECECE2"/>
      <g fill="none" stroke="#222A25">
        <circle cx="532" cy="400" r="220" stroke-width="3"/>
        <circle cx="668" cy="400" r="220" stroke-width="2" stroke-dasharray="10 8"/>
        <circle cx="600" cy="400" r="104" stroke="#D5A348" stroke-width="4.5"/>
        <line x1="120" y1="400" x2="1080" y2="400" stroke-opacity="0.28"/>
        <line x1="600" y1="70" x2="600" y2="730" stroke-opacity="0.28"/>
      </g>
      <rect x="591" y="391" width="18" height="18" fill="#222A25"/>
    </svg>`),
    width: 1800,
    height: 1350,
    sizeBytes: 270336,
    format: "WEBP",
    tags: ["示例", "蓝图", "莱茵生命"],
    palette: ["#ECECE2", "#222A25", "#D5A348"],
    colorTone: "neutral",
    isDemo: true,
  },
  {
    id: "X-009",
    title: "午后抹茶 · 书桌静物",
    en: "AFTERNOON MATCHA",
    department: "内置示例 · 本地预览",
    category: "日常切片",
    date: "2026-12-16 15:30",
    lead: "1500 × 1500 · 248 KB",
    clearance: "JPG",
    abstract: "低饱和暖米白与抹茶绿日常记录切片。",
    findings: ["支持在全部相册中一键导出 JSON 备份迁移设备"],
    source: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
      <rect width="1200" height="800" fill="#EFE8DC"/>
      <circle cx="600" cy="400" r="220" fill="#FFFDF8" stroke="#D5CBB8" stroke-width="6"/>
      <circle cx="600" cy="400" r="162" fill="#7BA05B"/>
      <circle cx="562" cy="362" r="58" fill="#9BC179" opacity="0.5"/>
      <rect x="780" y="366" width="88" height="68" rx="30" fill="none" stroke="#FFFDF8" stroke-width="24"/>
    </svg>`),
    width: 1500,
    height: 1500,
    sizeBytes: 253952,
    format: "JPG",
    tags: ["示例", "日常", "静物"],
    palette: ["#EFE8DC", "#7BA05B", "#9BC179"],
    colorTone: "green",
    isDemo: true,
  },
  {
    id: "X-010",
    title: "极地遥测 · 极光频谱",
    en: "NORTHERN TELEMETRY",
    department: "内置示例 · 本地预览",
    category: "日常切片",
    date: "2026-12-15 01:22",
    lead: "2560 × 1440 · 390 KB",
    clearance: "WEBP",
    abstract: "极夜上空的翡翠极光幕布，适合作为桌面剪贴板截图留档示例。",
    findings: [`按 ${pasteShortcut} 可直接将 ${isWindows ? "Windows" : "macOS"} 截屏贴入上传`],
    source: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
      <defs><linearGradient id="au" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#065F46"/><stop offset="55%" stop-color="#34D399"/><stop offset="100%" stop-color="#3B82F6"/></linearGradient></defs>
      <rect width="1200" height="800" fill="#0B1218"/>
      <path d="M0 375 Q360 160 675 320 T1200 215 L1200 505 Q840 415 510 520 T0 465 Z" fill="url(#au)" opacity="0.75"/>
      <path d="M0 625 L300 515 L570 600 L870 485 L1200 615 L1200 800 L0 800 Z" fill="#101A22"/>
    </svg>`),
    width: 2560,
    height: 1440,
    sizeBytes: 399360,
    format: "WEBP",
    tags: ["示例", "极光", "壁纸"],
    palette: ["#0B1218", "#34D399", "#3B82F6"],
    colorTone: "green",
    isDemo: true,
  },
];
