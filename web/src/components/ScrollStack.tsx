"use client";

// React Bits ScrollStack, adapted for window scrolling with the site's Lenis instance.
import {
  Fragment,
  Children,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from "react";
import "./ScrollStack.css";

export function ScrollStackItem({
  children,
  itemClassName = "",
}: {
  children: ReactNode;
  itemClassName?: string;
}) {
  return (
    <div className={"scroll-stack-card " + itemClassName}>
      {children}
      <span className="scroll-stack-card__shade" aria-hidden="true" />
    </div>
  );
}

export default function ScrollStack({
  children,
  anchors = false,
}: {
  children: ReactNode;
  anchors?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const inner = root.current!;
    const slots = Array.from(
      inner.querySelectorAll<HTMLElement>("[data-stack-slot]"),
    );
    const cards = slots.map((slot) => slot.firstElementChild as HTMLElement);
    let frame = 0;
    function update() {
      frame = 0;
      const bounds = slots.map((slot) => slot.getBoundingClientRect());
      const sticky = getComputedStyle(slots[0]).position === "sticky";
      const pins = slots.map((slot) => parseFloat(getComputedStyle(slot).top));
      let depth = 0;
      for (let i = cards.length - 1; i >= 0; i--) {
        const card = cards[i];
        if (sticky && i < cards.length - 1) {
          const start = pins[i] + bounds[i].height;
          depth += Math.max(
            0,
            Math.min(
              1,
              (start - bounds[i + 1].top) / Math.max(1, start - pins[i + 1]),
            ),
          );
        }
        const scale = 1 - depth * 0.035;
        card.style.transform = depth ? "scale(" + scale.toFixed(4) + ")" : "";
        card.style.setProperty("--scroll-stack-dim", String(depth * 0.075));
      }
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    const resize = new ResizeObserver(schedule);
    slots.forEach((slot) => resize.observe(slot));
    const visible = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        window.addEventListener("scroll", schedule, { passive: true });
        schedule();
      } else window.removeEventListener("scroll", schedule);
    });
    visible.observe(inner);
    window.addEventListener("resize", schedule);
    update();
    return () => {
      visible.disconnect();
      resize.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule);
    };
  }, []);
  const items = Children.toArray(children);
  return (
    <div className="scroll-stack" ref={root}>
      {items.map((child, index) => (
        <Fragment key={index}>
          {anchors && (
            <div
              data-stack-anchor=""
              aria-hidden="true"
              style={{
                scrollMarginTop:
                  "calc(var(--pin) + " + index + " * var(--step) - 96px)",
              }}
            />
          )}
          <div
            className="scroll-stack__slot"
            data-stack-slot=""
            style={{
              top: "calc(var(--pin) + " + index + " * var(--step))",
              paddingBottom:
                "calc(" + (items.length - index - 1) + " * var(--step))",
            }}
          >
            {child}
          </div>
        </Fragment>
      ))}
    </div>
  );
}
