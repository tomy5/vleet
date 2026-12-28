export type OfflineStatus = "unsupported" | "preparing" | "ready" | "waiting" | "failed";

/** 開いている文書のために、新版の有効化や再読み込みは強制しない。 */
export async function registerWebApp(scope: string, status?: (value: OfflineStatus) => void) {
  if (!window.isSecureContext || !("serviceWorker" in navigator)) {
    status?.("unsupported");
    return;
  }
  status?.("preparing");
  try {
    const workers = navigator.serviceWorker;
    const registration = await workers.register(scope + "sw.js", { scope, updateViaCache: "none" });
    if (status) {
      const update = () => {
        if (registration.waiting) status("waiting");
        else if (registration.active?.state === "activated") status("ready");
        else if (!registration.installing && !registration.active) status("failed");
      };
      const watch = () => registration.installing?.addEventListener("statechange", update);
      registration.addEventListener("updatefound", watch);
      watch();
      update();
      void workers.ready.then(update);
    }
    return registration;
  } catch (error) {
    status?.("failed");
    console.warn("Service Worker を登録できませんでした", error);
  }
}

type LaunchQueue = {
  setConsumer(consumer: (params: { files: readonly FileSystemHandle[] }) => void): void;
};

/** PWA のファイル関連付け。複数ファイルを開くかどうかはアプリが決める。 */
export function onLaunchFiles(open: (files: readonly FileSystemFileHandle[]) => void) {
  const { launchQueue } = window as Window & { launchQueue?: LaunchQueue };
  launchQueue?.setConsumer(({ files }) => {
    const handles = files.filter((file): file is FileSystemFileHandle => file.kind === "file");
    if (handles.length) open(handles);
  });
}
