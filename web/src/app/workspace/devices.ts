import { useCallback, useEffect, useState } from "react";

export type CameraFacing = "user" | "environment";

export function isMobileDevice(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia?.("(pointer: coarse)")?.matches) return true;
  return (
    navigator.maxTouchPoints > 0 &&
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
      navigator.userAgent || "",
    )
  );
}

export function inferFacingFromLabel(label: string): CameraFacing | undefined {
  const lower = label.toLowerCase();
  if (/\b(back|rear|environment|world|external)\b/.test(lower))
    return "environment";
  if (/\b(front|user|selfie|facetime)\b/.test(lower)) return "user";
  return undefined;
}

export async function enumerateVideoInputs(): Promise<MediaDeviceInfo[]> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices)
    return [];
  try {
    const list = await navigator.mediaDevices.enumerateDevices();
    return list.filter((item) => item.kind === "videoinput");
  } catch {
    return [];
  }
}

/** Pick the next front/rear facing preference or hardware camera when switching lenses. */
export function nextCameraDevice(opts: {
  active?: boolean;
  selected: string;
  currentFacing?: string;
  currentDeviceId?: string;
  devices: MediaDeviceInfo[];
}): string {
  if (opts.currentFacing === "user" || opts.currentFacing === "environment") {
    return opts.currentFacing === "environment" ? "user" : "environment";
  }
  if (opts.selected === "user" || opts.selected === "environment") {
    return opts.selected === "environment" ? "user" : "environment";
  }
  const usable = opts.devices.filter((d) => d.deviceId);
  if (usable.length > 1) {
    const activeId = opts.currentDeviceId || opts.selected;
    const idx = usable.findIndex((d) => d.deviceId === activeId);
    return usable[(idx + 1) % usable.length].deviceId;
  }
  return "environment";
}

export function formatTrackSummary(
  settings?: MediaTrackSettings,
  fallbackFacing?: string,
): string {
  if (!settings) {
    return fallbackFacing === "environment"
      ? "Rear camera preferred"
      : fallbackFacing === "user"
        ? "Front camera preferred"
        : "Camera ready";
  }
  const facing =
    settings.facingMode === "environment"
      ? "Rear camera"
      : settings.facingMode === "user"
        ? "Front camera"
        : "Active camera";
  const dims =
    settings.width && settings.height
      ? `${settings.width}×${settings.height}`
      : "";
  const fps = settings.frameRate ? `${Math.round(settings.frameRate)} fps` : "";
  return [facing, dims, fps].filter(Boolean).join(" · ");
}

export function useCameraDevices() {
  const [mobile, setMobile] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);

  const refresh = useCallback(() => {
    void enumerateVideoInputs().then(setDevices);
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      setMobile(isMobileDevice());
      refresh();
    });
    const media = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    media?.addEventListener?.("devicechange", refresh);
    return () => {
      media?.removeEventListener?.("devicechange", refresh);
    };
  }, [refresh]);

  return { mobile, devices, setDevices, refresh };
}
