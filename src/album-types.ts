export const ALBUM_COLUMNS = [
  "精选档案",
  "插画壁纸",
  "摄影记录",
  "视觉设计",
  "日常切片",
] as const;

export type AlbumColumn = (typeof ALBUM_COLUMNS)[number];

export type ColorTone =
  | "red"
  | "amber"
  | "green"
  | "blue"
  | "purple"
  | "neutral";

export type AiProviderId = "amd_radeon_cloud" | "nvidia_nim" | "custom";

export type AiStatus = "pending" | "done" | "failed";

export interface AiConfig {
  enabled: boolean;
  providerId: AiProviderId;
  baseUrl: string;
  apiKey: string;
  model: string;
  autoRouteTrack: boolean;
  dedupEnabled: boolean;
  rpmLimit: number;
  maxRetries: number;
  fallbackBaseUrl: string;
  fallbackApiKey: string;
  fallbackModel: string;
}

export interface AiAnalysisResult {
  title?: string;
  category?: string;
  tags: string[];
  abstract?: string;
  ocrText?: string;
  usedRoute?: string;
}

export interface PhotoRecord {
  /** Archive code e.g. X-001 */
  id: string;
  /** Display title */
  title: string;
  /** Filename or English subtitle */
  en: string;
  /** Storage node / source label (maps to legacy department) */
  department: string;
  /** Column category (one of ALBUM_COLUMNS) */
  category: string;
  /** Upload timestamp string */
  date: string;
  /** Dimensions & file size summary (maps to legacy lead) */
  lead: string;
  /** Format badge e.g. WEBP / PNG / JPG (maps to legacy clearance) */
  clearance: string;
  /** Description / note */
  abstract: string;
  /** Extra metadata lines / tags */
  findings: string[];
  /** Direct image URL (Bilibili BFS URL or data URL) */
  source: string;
  /** Pixel width */
  width: number;
  /** Pixel height */
  height: number;
  /** Size in bytes */
  sizeBytes: number;
  /** Image format uppercase */
  format: string;
  /** Tags */
  tags: string[];
  /** True for bundled showcase samples */
  isDemo?: boolean;
  /** 16-char hex 64-bit difference hash for local perceptual dedup */
  dhash?: string;
  /** Up to 3 dominant #RRGGBB hex colors */
  palette?: string[];
  /** Primary color tone bucket for spectrum filtering */
  colorTone?: ColorTone;
  /** Extracted visible text (OCR) */
  ocrText?: string;
  /** True if analyzed by vision AI */
  aiAnalyzed?: boolean;
  /** Background AI queue checkpoint status */
  aiStatus?: AiStatus;
  /** Last AI error summary when failed */
  aiError?: string;
}

export interface BiliAccount {
  loggedIn: boolean;
  uid?: string;
  uname?: string;
  face?: string;
  updatedAt?: string;
}

export interface BiliQrGenerateResult {
  url: string;
  qrcodeKey: string;
}

export interface BiliQrPollResult {
  status: "waiting" | "scanned" | "confirmed" | "expired" | "error";
  message: string;
  account?: BiliAccount;
}

export interface UploadResult {
  url: string;
  width: number;
  height: number;
  sizeBytes: number;
  format: string;
  provider: "bilibili" | "local";
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
