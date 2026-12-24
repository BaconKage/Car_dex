"use client";

import { memo, useId } from "react";
import { geometry } from "@/lib/art/geometry";
import { bodyStops, shade, toLch } from "@/lib/art/paint";
import type { Car } from "@/lib/dex/types";

interface Props {
  car: Pick<Car, "body" | "dim" | "rarity">;
  /** Hex paint. Leave out for a car still in primer. */
  paint?: string | null;
  /** mm of road the viewBox spans. A shared value keeps cars to scale with each other. */
  span?: number;
  className?: string;
  title?: string;
}

/** A to-scale side view. Unfound cars are flat primer; found ones are painted. */
export const CarArt = memo(function CarArt({ car, paint, span, className, title }: Props) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const g = geometry(car);
  const w = Math.max(span ?? 0, g.w * 1.04);
  const roof = span ? Math.max(g.h, span * 0.36) : g.h;
  const pad = 30;
  const view = `${(g.w - w) / 2} ${g.h - roof - pad} ${w} ${roof + pad * 2}`;

  if (!paint) {
    return (
      <svg viewBox={view} className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
        <g fill="var(--primer-shape)">
          {g.dark.map((d, i) => <path key={i} d={d} />)}
          <path d={g.body} />
          {g.wheels.map((q, i) => <circle key={i} {...q} />)}
        </g>
        <g fill="var(--primer)" opacity=".5">{g.glass.map((d, i) => <path key={i} d={d} />)}</g>
        <g stroke="var(--primer-shape)" strokeWidth={70}>{g.pillars.map((d, i) => <path key={i} d={d} />)}</g>
        <g fill="var(--primer)" opacity=".5">{g.wheels.map((q, i) => <circle key={i} cx={q.cx} cy={q.cy} r={q.r * 0.55} />)}</g>
      </svg>
    );
  }

  const dark = toLch(paint).l < 0.42;
  const line = shade(paint, dark ? -0.12 : -0.22);
  const glint = shade(paint, dark ? 0.35 : 0.25, 0.7);

  return (
    <svg viewBox={view} className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <linearGradient id={`b${id}`} x1="0" x2="0" y1="0" y2="1">
          {bodyStops(paint, car.rarity).map(([o, c]) => <stop key={o} offset={o} stopColor={c} />)}
        </linearGradient>
        <linearGradient id={`g${id}`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#59656b" />
          <stop offset=".45" stopColor="#1d2326" />
          <stop offset="1" stopColor="#0f1214" />
        </linearGradient>
        <clipPath id={`c${id}`}><path d={g.body} /></clipPath>
      </defs>
      <ellipse cx={g.w / 2} cy={g.h - 4} rx={g.w * 0.5} ry={34} fill="#15181a" opacity=".28" />
      {g.wheels.map((q, i) => <circle key={i} cx={q.cx} cy={q.cy} r={q.r * 1.1} fill="#0d0f10" />)}
      <g fill="#1b1e20">{g.dark.map((d, i) => <path key={i} d={d} />)}</g>
      <path d={g.body} fill={`url(#b${id})`} />
      <g clipPath={`url(#c${id})`}>
        {g.crease && <path d={g.crease} fill="none" stroke={glint} strokeWidth={22} opacity=".75" />}
        {g.crease && <path d={g.crease} fill="none" stroke={line} strokeWidth={16} opacity=".45" transform="translate(0 22)" />}
        <g stroke={line} strokeWidth={11} opacity=".8">{g.doors.map((d, i) => <path key={i} d={d} />)}</g>
        {g.head && <path d={g.head} fill="#eef4f5" stroke="#15181a" strokeWidth={9} />}
        {g.tail && <path d={g.tail} fill="#b3121a" stroke="#15181a" strokeWidth={9} />}
      </g>
      <g fill={`url(#g${id})`} stroke="#0f1214" strokeWidth={14}>{g.glass.map((d, i) => <path key={i} d={d} />)}</g>
      <g stroke={paint} strokeWidth={46}>{g.pillars.map((d, i) => <path key={i} d={d} />)}</g>
      {g.wheels.map((q, i) => (
        <g key={i}>
          <circle cx={q.cx} cy={q.cy} r={q.r} fill="#17191b" />
          <circle cx={q.cx} cy={q.cy} r={q.r * 0.66} fill={g.spokes ? "#17191b" : "#c9ced0"} />
          <g stroke={g.spokes ? "#d3b27a" : "#6f777b"} strokeWidth={g.spokes ? 26 : q.r * 0.13}>
            {Array.from({ length: g.spokes ? 6 : 5 }, (_, k) => {
              const n = g.spokes ? 6 : 5, a = (k / n) * Math.PI * (g.spokes ? 1 : 2) + 0.3;
              const R = q.r * (g.spokes ? 0.9 : 0.6), b = g.spokes ? R : 0;
              return <line key={k} x1={q.cx - Math.cos(a) * b} y1={q.cy - Math.sin(a) * b} x2={q.cx + Math.cos(a) * R} y2={q.cy + Math.sin(a) * R} />;
            })}
          </g>
          <circle cx={q.cx} cy={q.cy} r={q.r * 0.14} fill="#23272a" />
        </g>
      ))}
    </svg>
  );
});
