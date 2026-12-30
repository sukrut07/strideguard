"use client";

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
} from "react";
import { createPortal } from "react-dom";
import { Check } from "lucide-react";
import AnimatedList from "./AnimatedList";

export default function AnimatedSelect({
  className = "",
  ...props
}: ComponentPropsWithoutRef<"select">) {
  const field = useRef<HTMLSelectElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const id = useId();
  const [anchor, setAnchor] = useState<HTMLSelectElement | null>(null);
  const open = props.disabled ? null : anchor;

  useLayoutEffect(() => {
    const panel = popup.current;
    if (!open || !panel) return;
    const list = panel.querySelector<HTMLElement>('[role="listbox"]')!;
    function position() {
      const r = open!.getBoundingClientRect();
      const width = Math.min(innerWidth - 16, Math.max(190, r.width));
      const below = innerHeight - r.bottom;
      const above = below < 280 && r.top > below;
      Object.assign(panel!.style, {
        width: width + "px",
        left: Math.max(8, Math.min(r.left, innerWidth - width - 8)) + "px",
        top: above ? "auto" : r.bottom + 6 + "px",
        bottom: above ? innerHeight - r.top + 6 + "px" : "auto",
      });
      list.style.maxHeight = Math.min(280, (above ? r.top : below) - 16) + "px";
      if (r.bottom < 0 || r.top > innerHeight) setAnchor(null);
    }
    function outside(e: Event) {
      if (!panel!.contains(e.target as Node) && e.target !== open)
        setAnchor(null);
    }
    position();
    list.focus({ preventScroll: true });
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [open]);

  function close() {
    setAnchor(null);
    field.current?.focus({ preventScroll: true });
  }

  return (
    <>
      <select
        {...props}
        ref={field}
        className={`animated-select ${className}`}
        aria-expanded={!!open}
        aria-controls={open ? id : undefined}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.preventDefault();
          if (open) close();
          else setAnchor(e.currentTarget);
        }}
        onKeyDown={(e) => {
          if (["Enter", " ", "ArrowUp", "ArrowDown"].includes(e.key)) {
            e.preventDefault();
            setAnchor(e.currentTarget);
          }
        }}
      />
      {open &&
        createPortal(
          <div
            className="picker-popup"
            ref={popup}
            data-lenis-prevent
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape" || e.key === "Tab") {
                if (e.key === "Escape") e.preventDefault();
                close();
              }
            }}
          >
            <AnimatedList
              listId={id}
              label={
                props["aria-label"] ||
                open.labels?.[0]?.textContent?.trim() ||
                "Options"
              }
              items={Array.from(open.options, (option) => ({
                title: option.text,
                disabled: option.disabled,
              }))}
              initialSelectedIndex={open.selectedIndex}
              frame={false}
              showGradients={false}
              gap={3}
              radius={9}
              accentColor="var(--a)"
              stagger={0.025}
              maxHeight={280}
              style={{ width: "100%" }}
              renderItem={(
                item: { title: string; disabled?: boolean },
                i: number,
              ) => (
                <>
                  <span style={item.disabled ? { opacity: 0.45 } : undefined}>
                    {item.title}
                  </span>
                  {i === open.selectedIndex && <Check size={17} aria-hidden />}
                </>
              )}
              onItemSelect={(item: { disabled?: boolean }, i: number) => {
                if (item.disabled) return;
                const select = field.current;
                if (select && select.selectedIndex !== i) {
                  select.selectedIndex = i;
                  select.dispatchEvent(new Event("change", { bubbles: true }));
                }
                close();
              }}
            />
          </div>,
          open.closest("dialog") ?? document.fullscreenElement ?? document.body,
        )}
    </>
  );
}
