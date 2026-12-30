"use client";
import { SunMoon } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";

function subscribe(callback: () => void) {
  window.addEventListener("sg-theme", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("sg-theme", callback);
    window.removeEventListener("storage", callback);
  };
}

export default function Theme() {
  const dark = useSyncExternalStore(
    subscribe,
    () => !document.documentElement.classList.contains("light"),
    () => false,
  );

  useEffect(() => {
    for (const key of ["large", "contrast", "reduce", "plain"])
      document.documentElement.classList.toggle(
        key,
        localStorage[key] === "on",
      );
    document.documentElement.classList.toggle(
      "light",
      localStorage.theme !== "dark",
    );
    window.dispatchEvent(new Event("sg-theme"));
  }, []);

  return (
    <button
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={dark}
      className="ghost theme-toggle"
      onClick={() => {
        const isLight = document.documentElement.classList.toggle("light");
        localStorage.theme = isLight ? "light" : "dark";
        window.dispatchEvent(new Event("sg-theme"));
      }}
    >
      <SunMoon size={19} />
    </button>
  );
}
