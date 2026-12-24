import type { Car } from "../dex/types";
import { BODIES, type P } from "./bodies";

export interface Geometry {
  /** Drawing size in mm; y runs downwards, ground at h. */
  w: number;
  h: number;
  body: string;
  glass: string[];
  pillars: string[];
  doors: string[];
  crease: string | null;
  head: string | null;
  tail: string | null;
  dark: string[];
  wheels: { cx: number; cy: number; r: number }[];
  spokes: boolean;
}

/** A closed (or open) polyline with softened corners. */
function soften(pts: P[], closed: boolean): string {
  const n = pts.length;
  const cut = (i: number): [[number, number], [number, number], [number, number]] => {
    const p = pts[i], a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const r = p[2] ?? 0.5;
    return [
      [p[0] + (a[0] - p[0]) * r, p[1] + (a[1] - p[1]) * r],
      [p[0], p[1]],
      [p[0] + (b[0] - p[0]) * r, p[1] + (b[1] - p[1]) * r],
    ];
  };
  const f = (v: [number, number]) => `${v[0].toFixed(1)} ${v[1].toFixed(1)}`;
  let d = "";
  for (let i = 0; i < n; i++) {
    if (!closed && (i === 0 || i === n - 1)) {
      d += `${i ? "L" : "M"}${f([pts[i][0], pts[i][1]])}`;
      continue;
    }
    const [s, c, e] = cut(i);
    d += `${d ? "L" : "M"}${f(s)}Q${f(c)} ${f(e)}`;
  }
  return closed ? d + "Z" : d;
}

const cache = new Map<string, Geometry>();

export function geometry(car: Pick<Car, "body" | "dim">): Geometry {
  const key = `${car.body}/${car.dim[0]}/${car.dim[1]}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const shape = BODIES[car.body];
  const [L, H] = car.dim;
  const X = (x: number) => (x / 1000) * L;
  const Y = (y: number) => H - (y / 1000) * H;
  const map = (pts: P[]): P[] => pts.map(([x, y, r]) => [X(x), Y(y), r]);

  const wheels = shape.wheels.map((x) => ({ cx: X(x), cy: H - shape.wheel, r: shape.wheel }));

  /* Close the outline along the sill, cutting an arch over each wheel. */
  const top = soften([...map(shape.outline)], false);
  const sillY = Y(shape.sill);
  let under = "";
  for (const w of [...wheels].reverse()) {
    const R = w.r * 1.13;
    const dy = sillY - w.cy;
    const half = Math.sqrt(Math.max(R * R - dy * dy, 0));
    const x0 = w.cx + half, x1 = w.cx - half;
    under += `L${Math.min(x0, L * 0.995).toFixed(1)} ${sillY.toFixed(1)}A${R.toFixed(1)} ${R.toFixed(1)} 0 ${dy > 0 ? 1 : 0} 0 ${Math.max(x1, 0).toFixed(1)} ${sillY.toFixed(1)}`;
  }
  const exposed = car.body === "seven" || car.body === "modelt" || car.body === "rickshaw";

  const g: Geometry = {
    w: L,
    h: H,
    body: exposed ? soften(map(shape.outline), true) : `${top}${under}Z`,
    glass: shape.glass.map((p) => soften(map(p), true)),
    pillars: (shape.pillars ?? []).map(([a, b, y0, y1]) => `M${X(a)} ${Y(y0)}L${X(b)} ${Y(y1)}`),
    doors: (shape.doors ?? []).map(([x, y0, y1]) => `M${X(x)} ${Y(y0)}L${X(x)} ${Y(y1)}`),
    crease: shape.crease ? soften(map(shape.crease), false) : null,
    head: shape.head ? soften(map(shape.head), true) : null,
    tail: shape.tail ? soften(map(shape.tail), true) : null,
    dark: (shape.dark ?? []).map((p) => soften(map(p), true)),
    wheels,
    spokes: !!shape.spokes,
  };
  cache.set(key, g);
  return g;
}
