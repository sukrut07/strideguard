"use client";
// Adapted from the supplied React Bits AccordionGallery.
import { useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";

import "./AccordionGallery.css";

type Topic = {
  label: string;
  illustration?: string;
  background?: string;
  questions: string[][];
};

export default function AccordionGallery({ items }: { items: Topic[] }) {
  const root = useRef<HTMLDivElement>(null);
  const [active, select] = useState(0);
  const [vertical, orient] = useState(false);
  useLayoutEffect(() => {
    const media = matchMedia("(max-width: 960px)");
    const update = () => orient(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return (
    <div className="accordion-gallery" ref={root}>
      {items.map(({ label, questions, illustration, background }, i) => (
        <div
          className="ag-panel"
          key={label}
          data-open={active === i}
          style={{
            flexGrow: vertical
              ? 0
              : active === i
                ? ((items.length - 1) * 62) / 38
                : 1,
          }}

          onPointerEnter={(e) => {
            if (
              !vertical &&
              e.pointerType === "mouse" &&
              !root.current?.querySelector(":focus-visible")
            )
              select(i);
          }}
        >
          <button
            type="button"
            aria-expanded={active === i}
            aria-controls={"answers-" + i}
            onClick={() => select(i)}
            onKeyDown={(e) => {
              const forward = vertical ? "ArrowDown" : "ArrowRight",
                back = vertical ? "ArrowUp" : "ArrowLeft";
              const next =
                e.key === forward
                  ? (i + 1) % items.length
                  : e.key === back
                    ? (i + items.length - 1) % items.length
                    : -1;
              if (next >= 0) {
                e.preventDefault();
                select(next);
                root.current
                  ?.querySelectorAll<HTMLButtonElement>(".ag-panel > button")
                  [next]?.focus();
              }
            }}
          >
            <span
              className="ag-panel__media"
              style={{ backgroundColor: background }}
            >
              <picture style={{ display: "contents" }}>
                {!illustration && (
                  <source
                    media="(max-width:960px)"
                    srcSet={`/faq/${label.toLowerCase()}-360.webp 1x, /faq/${label.toLowerCase()}-720.webp 2x`}
                  />
                )}
                <Image
                  alt=""
                  src={
                    illustration
                      ? illustration === "team"
                        ? "/guide/team-680.webp"
                        : `/guide/${illustration}.webp`
                      : `/faq/${label.toLowerCase()}-720.webp`
                  }
                  width={1254}
                  height={1254}
                  sizes="(max-width:960px) 180px, 340px"
                />
              </picture>
            </span>
            <span className="ag-panel__label">
              <span>{label}</span>
            </span>
          </button>
          <div className="ag-answers" hidden={active !== i} id={"answers-" + i}>
            {questions.map(([q, a], j) => (
              <details key={q} name={"group-" + i} open={j === 0}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
