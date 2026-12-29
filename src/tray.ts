import { labelMarkSvg } from "./brand";
import { isWindows } from "./shortcuts";

// Use the same double loop as the archive label. AppKit tints the alpha mask.
async function menuMark() {
  const img = new Image();
  img.src =
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(
      labelMarkSvg.replace("<svg ", '<svg width="310" height="145" '),
    );
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 48;
  canvas.height = 36;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 7, 48, 22);
  return Array.from(ctx.getImageData(0, 0, 48, 36).data);
}

export async function setTrayEnabled(linked: boolean, enabled: boolean) {
  const { invoke } = await import("@tauri-apps/api/core");
  const mark = enabled && !isWindows ? await menuMark() : null;
  await invoke("tray_ready", { linked, enabled, mark });
}

interface Incoming {
  name: string;
  mime: string;
  data: string;
}

export async function trayStatus(message: string) {
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("tray_status", { message });
}

export async function installTray(
  linked: boolean,
  enabled: boolean,
  ingest: (files: File[]) => Promise<void>,
) {
  const { listen } = await import("@tauri-apps/api/event");
  await listen<Incoming[]>(
    "rhine-import",
    async ({ payload }) => {
      try {
        const files = payload.map(({ data, name, mime }) => {
          const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
          return new File([bytes], name, { type: mime });
        });
        await ingest(files);
      } catch (error) {
        await trayStatus("归档失败 · " + String(error));
      }
    },
    { target: "main" },
  );
  await setTrayEnabled(linked, enabled);
}
