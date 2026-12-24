"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { inkOn } from "@/lib/art/paint";
import { sprayPanel } from "@/lib/art/shader";
import { FINISH, dexNo, type Car } from "@/lib/dex";
import { calm } from "@/lib/feel";
import { stat } from "@/lib/game";
import { useGarage } from "@/lib/store";
import { CarArt } from "./CarArt";
import { FitText } from "./FitText";

export function usePhoto(blob: Blob | null | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) { setUrl(null); return; }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

/* Phone tilt is shared by every card. iPhones only allow it after asking. */
const device: { x: number; y: number; at: number } = { x: 0, y: 0, at: 0 };
let listening = false;
type AskingEvent = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };
export const tiltNeedsAsking = () => typeof DeviceOrientationEvent !== "undefined" && !!(DeviceOrientationEvent as AskingEvent).requestPermission;

export async function listenToTilt(ask = false): Promise<boolean> {
  if (listening) return true;
  if (typeof DeviceOrientationEvent === "undefined") return false;
  if (tiltNeedsAsking()) {
    if (!ask) return false;
    const answer = await (DeviceOrientationEvent as AskingEvent).requestPermission!().catch(() => "denied");
    if (answer !== "granted") return false;
  }
  listening = true;
  addEventListener("deviceorientation", (e) => {
    if (e.gamma === null || e.beta === null) return;
    device.x = Math.max(-1, Math.min(1, e.gamma / 32));
    device.y = Math.max(-1, Math.min(1, (e.beta - 42) / 32));
    device.at = performance.now();
  });
  return true;
}

interface Props {
  car: Car;
  hex: string;
  photo?: Blob | null;
  /** Moves with the phone or finger. Still cards are drawn once. */
  live?: boolean;
  className?: string;
}

export function PaintedCard({ car, hex, photo, live = false, className = "" }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const url = usePhoto(photo);
  const { units } = useGarage().profile;
  const ink = car.rarity === 5 ? "#15181a" : inkOn(hex);

  useLayoutEffect(() => {
    const el = root.current, cv = canvas.current;
    if (!el || !cv) return;
    const g = cv.getContext("2d");
    if (!g) return;
    const px = 2; // Drawn at 2x even on 1x screens, so the flakes stay fine.
    const job = { hex, rarity: car.rarity, seed: ((car.no || 77) * 0.137) % 1 };
    const size = () => {
      const w = Math.round(el.clientWidth * px), h = Math.round(el.clientHeight * px);
      if (w && h && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; return true; }
      return false;
    };
    const draw = (x: number, y: number) => { if (cv.width && cv.height) sprayPanel(g, job, [x, y], px); };
    size();
    draw(0.12, 0.08);

    const still = !live || calm();
    const ro = new ResizeObserver(() => { if (size()) draw(0.12, 0.08); });
    ro.observe(el);
    if (still) return () => ro.disconnect();

    void listenToTilt();
    let raf = 0, visible = true, x = 0, y = 0;
    let finger: { x: number; y: number } | null = null;
    const frame = (t: number) => {
      raf = 0;
      if (!visible) return;
      const held = finger ?? (performance.now() - device.at < 500 ? device : { x: Math.sin(t / 1900) * 0.5, y: Math.cos(t / 2600) * 0.32 });
      x += (held.x - x) * 0.12;
      y += (held.y - y) * 0.12;
      draw(x, -y);
      el.style.transform = `perspective(900px) rotateY(${(x * 13).toFixed(2)}deg) rotateX(${(-y * 11).toFixed(2)}deg)`;
      raf = requestAnimationFrame(frame);
    };
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      finger = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: ((e.clientY - r.top) / r.height) * 2 - 1 };
    };
    const leave = () => { finger = null; };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) raf = requestAnimationFrame(frame);
    });
    io.observe(el);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("pointercancel", leave);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("pointercancel", leave);
    };
  }, [hex, car.rarity, car.no, live]);

  return (
    <div ref={root} className={`card ${className}`} style={{ color: ink, textShadow: ink === "#15181a" ? undefined : "0 0 .5em rgb(0 0 0 / .4)" }}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="card-face">
        <div className="card-top"><span>{dexNo(car)}</span><span>{FINISH[car.rarity].name}</span></div>
        <div className="card-make">{car.make}</div>
        <FitText max={46} className="card-model">{car.model}</FitText>
        <div className="card-photo">
          {url ? <img src={url} alt={`Your photo of a ${car.make} ${car.model}`} draggable={false} /> : <CarArt car={car} paint={hex} span={5000} />}
        </div>
        <dl className="card-stats">
          {(["hp", "top", "sprint"] as const).map((k) => {
            const s = stat(car, k, units);
            return <div key={k}><dt>{s.label}</dt><dd>{s.value}<small>{s.unit}</small></dd></div>;
          })}
        </dl>
      </div>
    </div>
  );
}
