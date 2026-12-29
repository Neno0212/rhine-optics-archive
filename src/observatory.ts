import { formatBytes, type PhotoRecord } from "./album-types";
import { COLOR_TONES } from "./optical-analysis";
import { escapeHtml as esc } from "./html";
import "./observatory.css";

export function observatoryMarkup(
  records: PhotoRecord[],
  columns: string[],
  saved: Set<string>,
) {
  const photos = records.filter((r) => !r.isDemo);
  const total = photos.length;
  const count = (predicate: (r: PhotoRecord) => boolean) =>
    photos.filter(predicate).length;
  const done = count((r) => r.aiStatus === "done" || !!r.aiAnalyzed);
  const local = count((r) => /^(vault|data):/.test(r.source));
  const bytes = photos.reduce((sum, r) => sum + (Number(r.sizeBytes) || 0), 0);
  const size =
    bytes >= 1024 ** 3
      ? (bytes / 1024 ** 3).toFixed(2) + " GB"
      : bytes
        ? formatBytes(bytes)
        : "0 B";
  const tones = COLOR_TONES.slice(1).map((t) => ({
    ...t,
    n: count((r) => r.colorTone === t.id),
  }));
  const known = tones.reduce((n, t) => n + t.n, 0);
  const tags = new Map<string, number>();
  const dates = new Map<string, number>();
  for (const photo of photos) {
    for (const tag of new Set(photo.tags || [])) {
      if (tag && tag !== photo.format && !["本机", "B站图床"].includes(tag))
        tags.set(tag, (tags.get(tag) || 0) + 1);
    }
    const day = photo.date?.slice(0, 10);
    dates.set(day, (dates.get(day) || 0) + 1);
  }
  const top = [...tags].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const today = new Date();
  const days = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - 29 + i,
    );
    const date = [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-");
    return { date, n: dates.get(date) || 0 };
  });
  const peak = Math.max(1, ...days.map((d) => d.n));
  const nfmt = (n: number) =>
    n.toLocaleString("en-US", { minimumIntegerDigits: 2 });
  const heading = (num: string, en: string, zh: string) =>
    `<h3><i>${num}</i>${en}<span>${zh}</span></h3>`;
  const metrics = [
    ["影像档案", "SPECIMENS", nfmt(total)],
    ["影像总体积", "FILE SIZE", size],
    ["收藏", "SAVED", nfmt(count((r) => saved.has(r.id)))],
    [
      "AI 解析率",
      "ANALYZED",
      total ? Math.round((100 * done) / total) + "%" : "—",
    ],
  ];
  return `<div class="modal-backdrop"><section class="terminal-modal observatory" role="dialog" aria-modal="true" aria-label="光学观测台">
  <div class="modal-top"><span>RHINE OPTICS / VISUAL TELEMETRY</span><button data-action="close-modal" aria-label="关闭窗口">CLOSE <span>×</span></button></div>
  <h2>OPTICAL OBSERVATORY<small>光学观测台</small></h2>
  <div class="obs-stats">${metrics.map(([zh, en, value]) => `<div><span>${zh}　${en}</span><strong>${value}</strong></div>`).join("")}</div>
  <div class="obs-panels">
  <section>${heading("01", "SPECTRUM", "光谱分布")}
    <div class="obs-strip">${
      known
        ? tones
            .filter((t) => t.n)
            .map(
              (t) =>
                `<button data-obs-tone="${t.id}" style="flex:${t.n};background:${t.swatch}" title="${t.label} · ${t.n} 张" aria-label="${t.label} · ${t.n} 张"></button>`,
            )
            .join("")
        : "<span>等待光谱数据</span>"
    }</div>
    <div class="obs-tones">${tones.map((t) => `<button data-obs-tone="${t.id}" ${t.n ? "" : "disabled"}><i style="background:${t.swatch}"></i>${t.label}<b>${nfmt(t.n)}</b></button>`).join("")}</div>
  </section>
  <section>${heading("02", "ACTIVITY", "近 30 日归档")}
    <div class="obs-chart" aria-label="最近 30 日归档数量">${days.map(({ date, n }) => `<span title="${date} · ${n} 张"><i style="height:${(100 * n) / peak}%"></i></span>`).join("")}</div>
    <div class="obs-axis"><span>${days[0].date.slice(5)}</span><b>共 ${days.reduce((s, d) => s + d.n, 0)} 张</b><span>${days[29].date.slice(5)}</span></div>
  </section>
  <section>${heading("03", "TRACKS", "档案轨道")}
    ${columns
      .map((c, i) => {
        const n = count((r) => r.category === c);
        return `<button class="obs-track" data-obs-track="${i}" ${n ? "" : "disabled"}><span>${esc(c)}</span><i><b style="width:${(100 * n) / (total || 1)}%"></b></i>${nfmt(n)} ↗</button>`;
      })
      .join("")}
  </section>
  <section>${heading("04", "INDEX", "高频标签")}
    <div class="obs-tags">${top.map(([tag, n]) => `<button data-obs-tag="${esc(tag)}"># ${esc(tag)}　${n}</button>`).join("") || "暂无内容标签"}</div>
    <div class="obs-nodes"><span>本机归档　<b>${nfmt(local)}</b></span><span>外链　<b>${nfmt(total - local)}</b></span><span>AI 待重试　<b>${nfmt(count((r) => r.aiStatus === "failed"))}</b></span></div>
  </section></div>
  <div class="obs-footer"><span>${total ? "已排除内置样本 · 选择色系、轨道或标签查看图片" : "尚无私人档案 · 导入第一张图片后开始统计"}</span><button data-action="search">相册目录　↗</button></div>
  </section></div>`;
}
