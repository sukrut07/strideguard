"use client";
import { SunMoon } from "lucide-react";
import { useEffect } from "react";
export default function Theme() {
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
