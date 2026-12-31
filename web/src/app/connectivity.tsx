"use client";
import { useEffect, useState } from "react";
export default function Connectivity() {
  const [offline, setOffline] = useState(false);
  const [update, notify] = useState(false);
  useEffect(() => {
    let mounted = true;
    const refresh = () => setOffline(!navigator.onLine);
    queueMicrotask(refresh);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    const worker = navigator.serviceWorker;
    const changed = () => {
      if (mounted) notify(true);
    };
    if (worker && process.env.NODE_ENV === "production") {
      if (worker.controller)
        worker.addEventListener("controllerchange", changed);
      void worker
        .register("/sw.js", { updateViaCache: "none" })
        .then((reg) => {
          if (!mounted) return;
          if (reg.waiting) changed();
          reg.onupdatefound = () => {
            const next = reg.installing;
            next?.addEventListener("statechange", () => {
              if (next.state === "installed" && worker.controller) changed();
            });
          };
        })
        .catch(() => {
          /* Private browsing can disable registration. Online navigation still works. */
        });
    }
    return () => {
      mounted = false;
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", refresh);
      worker?.removeEventListener("controllerchange", changed);
    };
  }, []);
  return offline || update ? (
    <p role="status" className="wrap">
      {offline
        ? "Offline · Reconnect before saving or pairing."
        : "Update available · Save your work and reopen all StrideGuard tabs."}
    </p>
  ) : null;
}
