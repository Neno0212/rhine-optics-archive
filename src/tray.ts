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
  ingest: (files: File[]) => Promise<void>,
) {
  const { listen } = await import("@tauri-apps/api/event");
  const { invoke } = await import("@tauri-apps/api/core");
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
  await invoke("tray_ready", { linked });
}
