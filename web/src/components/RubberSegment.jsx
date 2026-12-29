"use client";

// React Bits RubberSegment, adapted for native navigation links and section tracking.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import "./RubberSegment.css";

const list = [
  ["Product", "/#product"],
  ["How it works", "/#how"],
  ["Assessments", "/#assessments"],
  ["Research", "/#research"],
  ["FAQ", "/#faq"],
  ["Documentation", "/documentation"],
];

export default function RubberSegment() {
  const path = usePathname();
  const [section, setSection] = useState(0);
  const index =
    path === "/" ? section : list.findIndex(([, href]) => href === path);
  useEffect(() => {
    if (path !== "/") return;
    const targets = list
      .filter(([, href]) => href.startsWith("/#"))
      .map(([, url]) => document.getElementById(url.slice(2)));
    const sync = () => {
      const next = targets.findLastIndex(
        (el) => el && el.getBoundingClientRect().top <= 135,
      );
      setSection(Math.max(0, next));
    };
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    return () => {
      window.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, [path]);
  const trackRef = useRef(null);
  const thumb = useRef(null);
  // CSS interpolates from the current edges even when scrolling skips sections.
  useLayoutEffect(() => {
    if (index < 0) return;
    const track = trackRef.current;
    const slider = thumb.current;
    const links = track.querySelectorAll("a");
    const align = () => {
      const bounds = slider.getBoundingClientRect();
      const link = links[index].getBoundingClientRect();
      slider.style.setProperty(
        "--segment-left",
        link.left - bounds.left + "px",
      );
      slider.style.setProperty(
        "--segment-right",
        bounds.right - link.right + "px",
      );
    };
    const previous = slider.dataset.index;
    slider.dataset.direction = Number(previous) < index ? "right" : "left";
    slider.dataset.index = String(index);
    align();
    const observer = new ResizeObserver(align);
    links.forEach((link) => observer.observe(link));
    return () => observer.disconnect();
  }, [index]);
  return (
    <nav ref={trackRef} aria-label="Main navigation" className="rubber-segment">
      {list.map(([label, href], i) => (
        <Link
          key={href}
          href={href}
          aria-current={
            index === i
              ? href.startsWith("/#")
                ? "location"
                : "page"
              : undefined
          }
          className="rubber-segment__item"
        >
          {label}
        </Link>
      ))}
      <div
        ref={thumb}
        aria-hidden="true"
        className="rubber-segment__thumb"
        style={{ visibility: index < 0 ? "hidden" : "visible" }}
      >
        {list.map(([label, href]) => (
          <span
            key={href}
            className="rubber-segment__item rubber-segment__copy"
          >
            {label}
          </span>
        ))}
      </div>
    </nav>
  );
}

export function MobileMenu() {
  const menu = useRef(null);
  useEffect(() => {
    const close = (e) => {
      if (!menu.current?.contains(e.target)) menu.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  return (
    <details
      ref={menu}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          menu.current.open = false;
          menu.current.querySelector("summary").focus();
        }
      }}
    >
      <summary>Menu</summary>
      <div>
        {[
          ...list,
          ["Launch workspace", "/workspace"],
          ["Try live detection", "/workspace#Live-Detection"],
        ].map(([label, href]) => (
          <Link
            key={href}
            href={href}
            onClick={() => {
              menu.current.open = false;
            }}
          >
            {label}
          </Link>
        ))}
      </div>
    </details>
  );
}
