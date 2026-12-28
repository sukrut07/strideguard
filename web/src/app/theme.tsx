"use client";
import { SunMoon } from "lucide-react";
import { useEffect } from "react";
export default function Theme() {
  useEffect(() => {
    document.documentElement.classList.toggle(
      "light",
      localStorage.theme === "light",
    );
  }, []);
  return (
    <button
      aria-label="Toggle light mode"
      className="ghost"
      onClick={() =>
        (localStorage.theme = document.documentElement.classList.toggle("light")
          ? "light"
          : "dark")
      }
    >
      <SunMoon size={19} />
    </button>
  );
}
