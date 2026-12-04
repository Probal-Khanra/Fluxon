import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { useAppStore } from "@/store/useAppStore";

let cachedUpdate: Update | null = null;

export async function checkForAppUpdate(
  silent = true
): Promise<{ available: boolean; version?: string; error?: string }> {
  const { settings, setAvailableUpdate, setUpdateToastVisible } =
    useAppStore.getState();

  try {
    const update = await check();
    if (!update) {
      return { available: false };
    }

    cachedUpdate = update;

    if (silent && settings.skippedUpdateVersion === update.version) {
      return { available: false };
    }

    setAvailableUpdate({
      version: update.version,
      notes: update.body ?? "",
    });
    setUpdateToastVisible(true);

    return { available: true, version: update.version };
  } catch (err) {
    if (silent) {
      return { available: false };
    }
    return {
      available: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function downloadAndInstallUpdate(
  onProgress: (percent: number) => void
): Promise<void> {
  const update = cachedUpdate ?? (await check());
  if (!update) {
    throw new Error("No update package available.");
  }

  let totalBytes = 0;
  let downloadedBytes = 0;

  await update.downloadAndInstall((event) => {
    if (event.event === "Started") {
      totalBytes = event.data.contentLength ?? 0;
      downloadedBytes = 0;
      onProgress(5);
    } else if (event.event === "Progress") {
      downloadedBytes += event.data.chunkLength;
      if (totalBytes > 0) {
        onProgress(Math.min(99, Math.round((downloadedBytes / totalBytes) * 100)));
      }
    } else if (event.event === "Finished") {
      onProgress(100);
    }
  });

  await relaunch();
}
