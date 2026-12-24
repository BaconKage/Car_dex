"use client";

import { inkOn, paintOf } from "./art/paint";
import { sprayPanel } from "./art/shader";
import { BRAND } from "./brand";
import { FINISH, dexNo, type Car } from "./dex";
import { stat, summary, huntProgress } from "./game";
import { findCar, garage, type Catch } from "./store";

type Ctx = CanvasRenderingContext2D;

/** One line of display type, as wide and as tall as the space allows. */
function fitLine(g: Ctx, text: string, x: number, y: number, w: number, max: number): number {
  const widths: CanvasFontStretch[] = "fontStretch" in g ? ["ultra-expanded", "extra-expanded", "expanded", "semi-expanded", "normal", "condensed", "ultra-condensed"] : ["normal"];
  for (const s of widths) {
    if ("fontStretch" in g) g.fontStretch = s;
    g.font = `900 ${max}px "Anybody Variable"`;
    if (g.measureText(text).width <= w) { g.fillText(text, x, y); return max; }
  }
  const size = Math.floor((max * w) / g.measureText(text).width);
  g.font = `900 ${size}px "Anybody Variable"`;
  g.fillText(text, x, y);
  return size;
}

function rounded(g: Ctx, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

/** A 9:16 story image of one card. */
export async function storyImage(car: Car, c: Catch): Promise<Blob> {
  await Promise.all([document.fonts.load('900 80px "Anybody Variable"'), document.fonts.load('700 40px "Overpass Variable"')]);
  const W = 1080, H = 1920;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d")!;
  const { catches, profile } = garage();
  const s = summary(catches, findCar);

  g.fillStyle = "#bfc5c1";
  g.fillRect(0, 0, W, H);

  // Overspray around where the card was painted.
  const halo = g.createRadialGradient(W / 2, 895, 380, W / 2, 895, 900);
  halo.addColorStop(0, c.paint.hex);
  halo.addColorStop(1, `${c.paint.hex}00`);
  g.globalAlpha = 0.55;
  g.fillStyle = halo;
  g.fillRect(0, 0, W, H);
  g.globalAlpha = 1;

  const x = 110, w = W - 220, h = 1050, y = 370;
  const panel = document.createElement("canvas");
  panel.width = w; panel.height = h;
  sprayPanel(panel.getContext("2d")!, { hex: c.paint.hex, rarity: car.rarity, seed: 0.37 }, [0.18, 0.12], 2);
  g.save();
  g.shadowColor = "rgba(15,18,20,.5)";
  g.shadowBlur = 70;
  g.shadowOffsetY = 34;
  g.fillStyle = "#15181a";
  rounded(g, x, y, w, h, 46);
  g.fill();
  g.restore();
  g.save();
  rounded(g, x, y, w, h, 46);
  g.clip();
  g.drawImage(panel, x, y);
  g.restore();

  const ink = car.rarity === 5 ? "#15181a" : inkOn(c.paint.hex);
  const pad = 52;
  g.fillStyle = ink;
  g.textBaseline = "alphabetic";
  g.font = '700 34px "Overpass Variable"';
  if ("fontStretch" in g) g.fontStretch = "normal";
  g.fillText(car.no ? `${dexNo(car)} / 151` : "Off-list", x + pad, y + 84);
  g.textAlign = "right";
  g.fillText(FINISH[car.rarity].name, x + w - pad, y + 84);
  g.textAlign = "left";
  g.fillText(car.make, x + pad, y + 150);
  fitLine(g, car.model, x + pad, y + 250, w - pad * 2, 118);

  const img = await createImageBitmap(c.photo);
  const pw = w - pad * 2, ph = (pw * 3) / 4, py = y + 292;
  g.save();
  rounded(g, x + pad, py, pw, ph, 22);
  g.clip();
  g.drawImage(img, x + pad, py, pw, ph);
  g.restore();
  img.close();

  const sy = py + ph + 92;
  (["hp", "top", "sprint"] as const).forEach((k, i) => {
    const v = stat(car, k, profile.units);
    const cx = x + pad + (pw / 3) * i;
    g.fillStyle = ink;
    if ("fontStretch" in g) g.fontStretch = "normal";
    g.font = '800 58px "Anybody Variable"';
    g.fillText(v.value, cx, sy);
    g.font = '600 28px "Overpass Variable"';
    g.fillText(v.unit ? `${v.label}, ${v.unit}` : v.label, cx, sy + 42);
  });

  // The dex so far, as a strip of paint.
  const by = 1590, step = (W - 220) / 151;
  for (let i = 1; i <= 151; i++) {
    const hit = [...s.latest.values()].find((k) => findCar(k.carId)?.no === i);
    g.fillStyle = hit ? hit.paint.hex : "#98a19c";
    g.fillRect(110 + (i - 1) * step, hit ? by - 16 : by, step - 1.6, hit ? 72 : 40);
  }
  g.fillStyle = "#15181a";
  g.font = '700 38px "Overpass Variable"';
  g.fillText(`${s.core} of 151 found`, 110, by + 122);
  g.textAlign = "right";
  g.font = '900 44px "Anybody Variable"';
  g.fillText(BRAND.name, W - 110, by + 122);
  g.textAlign = "left";
  return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("encode"))), "image/jpeg", 0.92));
}

export type Shared = "shared" | "saved" | "copied" | "cancelled";

export async function shareCard(car: Car, c: Catch): Promise<Shared> {
  const file = new File([await storyImage(car, c)], `${car.id}.jpg`, { type: "image/jpeg" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
    }
  }
  download(file, file.name);
  return "saved";
}

export function download(b: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export async function shareText(text: string, url?: string): Promise<Shared> {
  if (navigator.share) {
    try {
      await navigator.share(url ? { text, url } : { text });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
    }
  }
  await navigator.clipboard.writeText(url ? `${text} ${url}` : text);
  return "copied";
}

const SQUARE: Record<string, string> = {
  white: "⬜", silver: "⬜", grey: "◻️", black: "⬛", blue: "🟦", red: "🟥", green: "🟩",
  yellow: "🟨", orange: "🟧", brown: "🟫", purple: "🟪", pink: "🌸",
};

/** Spoiler-free, like the good word games. */
export function huntText(day: string, streak: number): string {
  const rows = huntProgress(day, garage().catches, findCar);
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(y, m - 1, d).toLocaleDateString("en", { day: "numeric", month: "short" });
  const squares = rows.map((r) => (r.by ? SQUARE[paintOf(r.by.paint.id).id] : "✖️")).join("");
  return `${BRAND.name} hunt, ${date}\n${squares} ${rows.filter((r) => r.by).length}/3${streak > 1 ? `\n${streak} days running` : ""}`;
}

