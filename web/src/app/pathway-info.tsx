"use client";

import { Info } from "lucide-react";
import { useId, useState } from "react";

export default function PathwayInfo({
  name,
  explanation,
}: {
  name: string;
  explanation: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <div
      className="pathway-info"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setOpen(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") setOpen(false);
      }}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <button
        type="button"
        aria-label={"About " + name}
        aria-describedby={id}
        aria-expanded={open}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) setOpen(true);
        }}
        onClick={(e) => {
          e.currentTarget.focus();
          if (e.detail === 0 || !window.matchMedia("(hover: hover)").matches)
            setOpen((value) => !value);
          else setOpen(true);
        }}
      >
        <Info size={20} aria-hidden="true" />
      </button>
      <div role="tooltip" id={id} hidden={!open}>
        {explanation}
      </div>
    </div>
  );
}
