import { useCallback, useEffect, useState } from "react";

export type CameraFacing = "user" | "environment";
export type CameraPermission =
  | "granted"
  | "prompt"
  | "denied"
  | "unsupported"
  | "unknown";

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

export async function queryCameraPermission(): Promise<CameraPermission> {
  if (
    typeof window !== "undefined" &&
    window.isSecureContext === false
  ) {
    return "unsupported";
  }
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia)
    return "unsupported";
  try {
    const perm = await navigator.permissions?.query?.({
      name: "camera" as PermissionName,
    });
    if (perm?.state === "granted" || perm?.state === "prompt" || perm?.state === "denied") {
      return perm.state;
    }
  } catch {
    // Firefox and Safari do not expose the "camera" descriptor in Permissions API.
  }
  return "unknown";
}

/** Pick the next front/rear facing preference or hardware camera when switching lenses. */
export function nextCameraDevice(opts: {
  active?: boolean;
  selected: string;
  currentFacing?: string;
  currentLabel?: string;
  currentDeviceId?: string;
  devices: MediaDeviceInfo[];
}): string {
  const resolvedFacing =
    opts.currentFacing || inferFacingFromLabel(opts.currentLabel || "");
  if (resolvedFacing === "user" || resolvedFacing === "environment") {
    return resolvedFacing === "environment" ? "user" : "environment";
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
  trackLabel?: string,
): string {
  const inferred =
    settings?.facingMode || inferFacingFromLabel(trackLabel || "");
  if (!settings) {
    return fallbackFacing === "environment"
      ? "Rear camera preferred"
      : fallbackFacing === "user"
        ? "Front camera preferred"
        : "Camera ready";
  }
  const facing =
    inferred === "environment"
      ? "Rear camera"
      : inferred === "user"
        ? "Front camera"
        : trackLabel || "Active camera";
  const dims =
    settings.width && settings.height
      ? `${settings.width}×${settings.height}`
      : "";
  const fps = settings.frameRate ? `${Math.round(settings.frameRate)} fps` : "";
  return [facing, dims, fps].filter(Boolean).join(" · ");
}

export function describeCameraInventory(opts: {
  mobile: boolean;
  permission: CameraPermission;
  devices: MediaDeviceInfo[];
  active?: boolean;
  settings?: MediaTrackSettings;
  trackLabel?: string;
  fallbackFacing?: string;
}): string {
  const parts: string[] = [
    opts.mobile ? "Mobile device detected" : "Desktop browser",
  ];
  const labeled = opts.devices.filter((d) => d.deviceId);
  if (opts.permission === "unsupported") {
    parts.push("Camera requires HTTPS or localhost");
  } else if (opts.permission === "denied") {
    parts.push("Camera blocked in browser settings");
  } else if (labeled.length > 0) {
    parts.push(`${labeled.length} camera${labeled.length > 1 ? "s" : ""} detected`);
  } else if (opts.devices.length > 0) {
    parts.push("Grant camera permission to detect lenses");
  } else {
    parts.push("No cameras detected yet");
  }
  if (opts.active) {
    parts.push(
      formatTrackSummary(opts.settings, opts.fallbackFacing, opts.trackLabel),
    );
  }
  return parts.join(" · ");
}

export function useCameraDevices() {
  const [mobile, setMobile] = useState(false);
  const [permission, setPermission] = useState<CameraPermission>("unknown");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);

  const refresh = useCallback(() => {
    void enumerateVideoInputs().then(setDevices);
    void queryCameraPermission().then(setPermission);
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

  return { mobile, permission, devices, setDevices, refresh };
}
