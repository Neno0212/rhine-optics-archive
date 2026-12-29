const paths = {
  album: "M3 4h18v16H3zM3 16l5-5 5 5 3-3 5 5M14 8h2v2h-2z",
  activity: "M2 12h3l2-6 4 13 3-16 3 13 2-4h3",
  saved: "M12 21 3 12V6l3-3h4l2 3 2-3h4l3 3v6z",
  upload: "M12 16V3M6 9l6-6 6 6M3 15v6h18v-6",
  settings:
    "M10 2h4l.7 3 2 .9L19.5 5l2 3.5-2.3 2.1v2.8l2.3 2.1-2 3.5-2.8-.9-2 .9-.7 3h-4l-.7-3-2-.9-2.8.9-2-3.5 2.3-2.1v-2.8L2.5 8.5l2-3.5 2.8.9 2-.9zM15.5 12a3.5 3.5 0 1 0-7 0 3.5 3.5 0 1 0 7 0",
  forward: "M4 12h16m-7-7 7 7-7 7",
  open: "M5 19 19 5M7 5h12v12",
  replay: "M20 9a8.5 8.5 0 1 0 0 6M20 3v6h-6",
  back: "M20 12H4m7-7-7 7 7 7",
  copy: "M8 8h12v13H8zM4 16V3h12",
  link: "M9 15l6-6M10 6l2-2a5.66 5.66 0 0 1 8 8l-2 2M6 10l-2 2a5.66 5.66 0 0 0 8 8l2-2",
  download: "M12 3v13m-6-6 6 6 6-6M3 20h18",
  trash: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  check: "M4 12l5 5L20 6",
  filter: "M3 8h4m4 0h10M3 16h10m4 0h4M7 6h4v4H7zM13 14h4v4h-4z",
};
export function icon(name: keyof typeof paths) {
  return `<svg class="terminal-icon" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="miter" stroke-linecap="square"><path d="${paths[name]}"/></svg>`;
}

const headings = {
  search: ["02 / VISUAL DIRECTORY", "相册目录", "Photo library"],
  saved: ["03 / SAVED IMAGES", "收藏图像", "Favorites"],
  observatory: ["04 / OPTICAL ANALYSIS", "光学观测台", "Observatory"],
  settings: ["05 / SYSTEM PREFERENCES", "终端设置", "Preferences"],
};
export function pageHeading(page: keyof typeof headings, actions = "") {
  const [code, title, subtitle] = headings[page];
  const headerHints = page === "settings" || page === "observatory";
  return `<header class="page-heading">
    <div class="page-title"><div>${code}</div><h2>${title}<small>${subtitle}</small></h2></div>
    ${actions}
    ${headerHints ? '<div data-pad-hint="' + page + '"></div>' : ""}
    <button class="page-back" data-action="close-modal" aria-label="返回" title="返回 (Esc)">${headerHints ? '<span data-pad-slot="back"></span>' : ""}${icon("back")}返回</button>
  </header>`;
}

const sections = {
  account: ["账号与上传", "账号"],
  library: ["相册与备份", "相册"],
  analysis: ["AI 解析", "AI"],
  interface: ["外观与声音", "外观"],
  graphics: ["动效与画质", "画质"],
};
export type SettingsPage = keyof typeof sections;
const pages = Object.keys(sections) as SettingsPage[];

export function preferencePages(
  active: SettingsPage,
  body: Record<SettingsPage, string>,
) {
  return `<nav class="preference-tabs" role="tablist" aria-label="设置分类">
    <span data-pad-slot="prev" aria-hidden="true"></span>
    ${pages.map((id) => `<button id="pref-${id}" role="tab" aria-selected="${active === id}" tabindex="${active === id ? 0 : -1}" aria-controls="pane-${id}" aria-label="${sections[id][0]}"><span>${sections[id][0]}</span><span>${sections[id][1]}</span></button>`).join("")}
    <span data-pad-slot="next" aria-hidden="true"></span>
  </nav>
  ${pages.map((id) => `<section class="preference-page" id="pane-${id}" role="tabpanel" aria-labelledby="pref-${id}" ${active === id ? "" : "hidden"}>${body[id]}</section>`).join("")}`;
}

// Keep the inactive forms mounted so changing a tab never discards draft fields.
export function bindPreferencePages(
  panel: HTMLElement,
  changed: (id: SettingsPage) => void,
) {
  const tabs = pages.map((id) =>
    panel.querySelector<HTMLButtonElement>("#pref-" + id)!,
  );
  function activate(index: number) {
    tabs.forEach((button, i) => {
      button.tabIndex = i === index ? 0 : -1;
      button.setAttribute("aria-selected", String(i === index));
      panel.querySelector<HTMLElement>("#pane-" + pages[i])!.hidden =
        i !== index;
    });
    changed(pages[index]);
    panel.scrollTop = 0;
    tabs[index].focus({ preventScroll: true });
    tabs[index].scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  tabs.forEach((button, i) => {
    button.onclick = () => activate(i);
    button.onkeydown = (e) => {
      const destinations: Record<string, number> = {
        ArrowLeft: (i + tabs.length - 1) % tabs.length,
        ArrowRight: (i + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      };
      if (!Object.hasOwn(destinations, e.key)) return;
      e.preventDefault();
      activate(destinations[e.key]);
    };
  });
}
