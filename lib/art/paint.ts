import type { Rarity } from "../dex/types";

export const PAINTS = [
  { id: "white", name: "White", hex: "#F1F2EF" },
  { id: "silver", name: "Silver", hex: "#B9BFC3" },
  { id: "grey", name: "Grey", hex: "#686E73" },
  { id: "black", name: "Black", hex: "#1B1D20" },
  { id: "blue", name: "Blue", hex: "#1F55B5" },
  { id: "red", name: "Red", hex: "#C81F22" },
  { id: "green", name: "Green", hex: "#1F6B45" },
  { id: "yellow", name: "Yellow", hex: "#F3C318" },
  { id: "orange", name: "Orange", hex: "#EE6A1C" },
  { id: "brown", name: "Brown", hex: "#6B4630" },
  { id: "purple", name: "Purple", hex: "#5B2F93" },
  { id: "pink", name: "Pink", hex: "#E88AAE" },
] as const;

export type PaintId = (typeof PAINTS)[number]["id"];
export const paintOf = (id: string) => PAINTS.find((p) => p.id === id) ?? PAINTS[1];

/* ---- OKLCH, so lightening a yellow doesn't turn it to mud ---- */

type LCH = { l: number; c: number; h: number };

export const isHex = (s: string) => /^#[0-9a-f]{6}$/i.test(s);

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

export function toLch(hex: string): LCH {
  const [r, g, b] = hexToRgb(hex).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: L, c: Math.hypot(A, B), h: Math.atan2(B, A) };
}

export function toHex({ l, c, h }: LCH): string {
  const A = c * Math.cos(h), B = c * Math.sin(h);
  const x = (l + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const y = (l - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const z = (l - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const rgb = [
    4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
    -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
    -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
  ];
  return "#" + rgb.map((v) => Math.round(Math.min(1, Math.max(0, gam(Math.min(1, Math.max(0, v))))) * 255).toString(16).padStart(2, "0")).join("");
}

export function shade(hex: string, dl: number, dc = 1, dh = 0): string {
  const p = toLch(hex);
  return toHex({ l: Math.min(0.995, Math.max(0.04, p.l + dl)), c: p.c * dc, h: p.h + (dh * Math.PI) / 180 });
}

export const luminance = (hex: string) => {
  const [r, g, b] = hexToRgb(hex).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Ink or white: whichever reads better on this paint. */
export const inkOn = (hex: string) => (luminance(hex) > 0.22 ? "#15181a" : "#ffffff");

/** Which of the twelve paint families a hex belongs to. */
export function familyOf(hex: string): PaintId {
  const p = toLch(hex);
  let best: PaintId = "silver", score = Infinity;
  for (const q of PAINTS) {
    const t = toLch(q.hex);
    const da = p.c * Math.cos(p.h) - t.c * Math.cos(t.h);
    const db = p.c * Math.sin(p.h) - t.c * Math.sin(t.h);
    const d = (p.l - t.l) ** 2 * 0.5 + (da * da + db * db) * 6;
    if (d < score) [best, score] = [q.id, d];
  }
  return best;
}

/** Pearls flip towards the prettier neighbour: greens to blue, everything else to red or violet. */
export function pearlTurn(hex: string): 1 | -1 {
  const deg = ((toLch(hex).h * 180) / Math.PI + 360) % 360;
  return deg > 115 && deg < 250 ? 1 : -1;
}

/** Side-of-the-car reflection stops, top to bottom, for each finish. */
export function bodyStops(hex: string, rarity: Rarity): [number, string][] {
  switch (rarity) {
    case 1:
      return [[0, shade(hex, 0.07)], [0.42, hex], [0.62, shade(hex, -0.03)], [1, shade(hex, -0.16)]];
    case 2:
      return [[0, shade(hex, 0.2, 0.8)], [0.34, shade(hex, 0.02)], [0.46, shade(hex, 0.24, 0.7)], [0.56, hex], [1, shade(hex, -0.2)]];
    case 3: {
      const k = pearlTurn(hex);
      return [[0, shade(hex, 0.22, 0.8, -k * 40)], [0.36, shade(hex, 0.04, 1, -k * 12)], [0.47, shade(hex, 0.3, 0.6, k * 40)], [0.6, shade(hex, 0, 1.05, k * 14)], [1, shade(hex, -0.18, 1.1, k * 55)]];
    }
    case 4:
      return [[0, shade(hex, 0.12, 1.25)], [0.3, shade(hex, -0.12, 1.2)], [0.42, shade(hex, 0.3, 1.1)], [0.5, shade(hex, 0.02, 1.35)], [0.78, shade(hex, -0.2, 1.1)], [1, shade(hex, -0.3)]];
    case 5: {
      const t = (l: number, k = 0.35) => { const p = toLch(hex); return toHex({ l, c: Math.min(p.c, 0.16) * k, h: p.h }); };
      return [[0, t(0.97)], [0.3, t(0.78, 0.7)], [0.44, t(0.99, 0.2)], [0.5, t(0.3, 0.9)], [0.56, t(0.46, 1)], [0.8, t(0.86, 0.6)], [1, t(0.55, 0.8)]];
    }
  }
}
