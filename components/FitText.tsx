"use client";

import { useLayoutEffect, useRef } from "react";

interface Props {
  children: string;
  /** Tallest the type may get, in px. */
  max: number;
  className?: string;
  as?: "h1" | "h2" | "p" | "span";
  heading?: boolean;
}

/**
 * Sets a name the way a car wears it on the boot lid: edge to edge.
 * Short names go wide, long ones go narrow, using the font's width axis,
 * and only shrink when it runs out.
 */
export function FitText({ children, max, className = "", as: Tag = "p", heading }: Props) {
  const box = useRef<HTMLElement>(null);
  const text = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const b = box.current, t = text.current;
    if (!b || !t) return;
    let width = -1;
    const fit = () => {
      const room = b.clientWidth;
      if (!room || room === width) return;
      width = room;
      const wide = (w: number, size = max) => {
        t.style.fontSize = `${size}px`;
        t.style.fontStretch = `${w}%`;
        return t.offsetWidth;
      };
      if (wide(150) <= room) return;
      const tight = wide(50);
      if (tight > room) { wide(50, Math.floor((max * room) / tight)); return; }
      let lo = 50, hi = 150;
      for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2; if (wide(mid) <= room) lo = mid; else hi = mid; }
      wide(lo);
    };
    fit();
    const again = () => { width = -1; fit(); };
    document.fonts?.ready.then(again);
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    return () => ro.disconnect();
  }, [children, max]);

  return (
    <Tag ref={box as never} className={`fit ${className}`} {...(heading ? { "data-heading": "", tabIndex: -1 } : {})}>
      <span ref={text}>{children}</span>
    </Tag>
  );
}
