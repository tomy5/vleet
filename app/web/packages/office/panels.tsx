import { useEffect, useRef, useState } from "react";
import * as React from "react";

type Side = "left" | "right";

function maxWidth(min: number, ratio: number) {
  // 左右を同時に広げても表を残す。
  return Math.max(min, Math.floor(window.innerWidth * ratio));
}

export function PanelResizer({ side, width, onResize, label, min, ratio }: {
  min: number;
  ratio: number;
  label: string;
  side: Side;
  width: number;
  onResize: (width: number) => void;
}): React.ReactElement {
  const left = side === "left";
  const [max, setMax] = useState(() => typeof window === "undefined" ? width : maxWidth(min, ratio));
  const drag = useRef<{ id: number; x: number; width: number } | null>(null);
  const resize = (next: number) => onResize(Math.round(Math.max(min, Math.min(max, next))));
  const direction = left ? 1 : -1;

  useEffect(() => {
    const fit = () => setMax(maxWidth(min, ratio));
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [min, ratio]);

  useEffect(() => {
    if (width > max) onResize(max);
  }, [width, max, onResize]);

  useEffect(() => () => {
    if (drag.current) document.body.classList.remove("resizing-panel");
  }, []);

  return (
    <div
      className={left ? "panel-resizer sidebar-resizer" : "panel-resizer"}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      data-testid={left ? "sidebar-resizer" : "panel-resizer"}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary || drag.current) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { id: e.pointerId, x: e.clientX, width };
        document.body.classList.add("resizing-panel");
      }}
      onPointerMove={(e) => {
        const start = drag.current;
        if (start?.id === e.pointerId) resize(start.width + direction * (e.clientX - start.x));
      }}
      onLostPointerCapture={(e) => {
        if (drag.current?.id !== e.pointerId) return;
        drag.current = null;
        document.body.classList.remove("resizing-panel");
      }}
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        e.stopPropagation();
        resize(width + direction * (e.key === "ArrowRight" ? 16 : -16));
      }}
    />
  );
}
