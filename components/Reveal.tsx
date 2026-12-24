"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { dexNo, engineLabel, type Car } from "@/lib/dex";
import { buzz, calm } from "@/lib/feel";
import { levelOf, summary, type Score } from "@/lib/game";
import { go } from "@/lib/route";
import { shareCard } from "@/lib/share";
import { blip, sfx, startSpray, unlockAudio, type Spray } from "@/lib/sound";
import { findCar, useGarage, type Catch } from "@/lib/store";
import { CarArt } from "./CarArt";
import { PaintedCard } from "./PaintedCard";

const COLS = 16, ROWS = 22;

interface Props {
  car: Car;
  entry: Catch;
  score: Score;
  saved: boolean;
  guess: string | null;
  onAgain: () => void;
  onWrong: () => void;
}

/** The card arrives in primer. You paint it with your finger. */
export function Reveal({ car, entry, score, saved, guess, onAgain, onWrong }: Props) {
  const primer = useRef<HTMLCanvasElement>(null);
  const [touched, setTouched] = useState(false);
  const [done, setDone] = useState(false);
  const [sharing, setSharing] = useState("");
  const finish = useRef<() => void>(() => {});

  useEffect(() => {
    const cv = primer.current;
    if (!cv) return;
    const g = cv.getContext("2d")!;
    const px = Math.min(devicePixelRatio || 1, 2);
    const W = cv.clientWidth, H = cv.clientHeight;
    cv.width = W * px;
    cv.height = H * px;
    g.scale(px, px);

    // Matt primer, with a little tooth.
    g.fillStyle = "#a9b1ac";
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 5200; i++) {
      g.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,.10)" : "rgba(20,26,24,.09)";
      g.fillRect(Math.random() * W, Math.random() * H, 1, 1);
    }

    const cells = new Uint8Array(COLS * ROWS);
    let covered = 0, over = false, spray: Spray | null = null, raf = 0;
    const R = W * 0.17;

    const dab = (x: number, y: number, r = R) => {
      g.globalCompositeOperation = "destination-out";
      const soft = g.createRadialGradient(x, y, 0, x, y, r);
      soft.addColorStop(0, "rgba(0,0,0,.55)");
      soft.addColorStop(0.55, "rgba(0,0,0,.28)");
      soft.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = soft;
      g.fillRect(x - r, y - r, r * 2, r * 2);
      g.fillStyle = "#000";
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * 6.283, d = r * (0.35 + Math.random() * 0.95), s = Math.random() * 1.5 + 0.4;
        g.beginPath();
        g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, s, 0, 6.283);
        g.fill();
      }
      const cw = W / COLS, ch = H / ROWS;
      for (let cy = Math.max(0, Math.floor((y - r * 0.7) / ch)); cy <= Math.min(ROWS - 1, Math.floor((y + r * 0.7) / ch)); cy++) {
        for (let cx = Math.max(0, Math.floor((x - r * 0.7) / cw)); cx <= Math.min(COLS - 1, Math.floor((x + r * 0.7) / cw)); cx++) {
          const i = cy * COLS + cx;
          if (cells[i] < 3 && ++cells[i] === 3) covered++;
        }
      }
    };

    const complete = () => {
      if (over) return;
      over = true;
      spray?.stop();
      cv.classList.add("gone");
      buzz([30, 40, 90]);
      sfx.done();
      setTimeout(() => blip(car), 350);
      setDone(true);
    };

    /** Zig-zag down the card, for anyone who can't or won't drag. */
    finish.current = () => {
      if (over) return;
      setTouched(true);
      if (calm()) { complete(); return; }
      spray ??= startSpray();
      spray?.flow(0.8);
      const t0 = performance.now(), T = 1300;
      const run = (t: number) => {
        const k = Math.min(1, (t - t0) / T);
        for (let i = 0; i < 4; i++) {
          const q = Math.min(1, k + i * 0.006);
          const row = q * 5.5;
          dab(W * (0.5 + 0.44 * Math.cos(row * Math.PI)), H * (0.06 + q * 0.9), R * 1.25);
        }
        if (k < 1 && !over) raf = requestAnimationFrame(run);
        else complete();
      };
      raf = requestAnimationFrame(run);
    };

    let last: { x: number; y: number; t: number } | null = null;
    const at = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H, t: performance.now() };
    };
    const down = (e: PointerEvent) => {
      if (over) return;
      cv.setPointerCapture(e.pointerId);
      unlockAudio();
      spray ??= startSpray();
      setTouched(true);
      last = at(e);
      dab(last.x, last.y);
      spray?.flow(0.6);
      buzz(8);
    };
    const move = (e: PointerEvent) => {
      if (!last || over) return;
      for (const ev of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
        const p = at(ev), dx = p.x - last.x, dy = p.y - last.y, len = Math.hypot(dx, dy);
        const steps = Math.max(1, Math.floor(len / (R * 0.28)));
        for (let i = 1; i <= steps; i++) dab(last.x + (dx * i) / steps, last.y + (dy * i) / steps);
        spray?.flow(Math.min(1, 0.45 + len / 40));
        last = p;
      }
      if (covered / (COLS * ROWS) > 0.7) complete();
    };
    const up = () => { last = null; spray?.flow(0); };
    cv.addEventListener("pointerdown", down);
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerup", up);
    cv.addEventListener("pointercancel", up);
    return () => {
      over = true;
      cancelAnimationFrame(raf);
      spray?.stop();
      cv.removeEventListener("pointerdown", down);
      cv.removeEventListener("pointermove", move);
      cv.removeEventListener("pointerup", up);
      cv.removeEventListener("pointercancel", up);
    };
  }, [car]);

  const share = useCallback(async () => {
    setSharing("Making the picture…");
    try {
      const r = await shareCard(car, entry);
      setSharing(r === "saved" ? "Saved to your downloads" : "");
    } catch {
      setSharing("Couldn't make the picture");
    }
  }, [car, entry]);

  const heading = score.isNew ? "New to your dex" : score.isNewPaint ? "Same car, new paint" : "Good to see you again";

  return (
    <div className="booth reveal" data-done={done} style={{ ["--paint" as string]: entry.paint.hex }}>
      <div className="tubes" aria-hidden="true" />
      <div className="reveal-card">
        <PaintedCard car={car} hex={entry.paint.hex} photo={entry.photo} live={done} />
        <canvas ref={primer} className="primer-coat" aria-hidden="true" />
        {!done && (
          <div className="primer-art" data-touched={touched} aria-hidden="true">
            <CarArt car={car} span={5000} />
          </div>
        )}
      </div>

      {!done ? (
        <div className="reveal-ask">
          <h1 data-heading tabIndex={-1}>Drag to spray it</h1>
          <button className="btn btn-ghost" onClick={() => finish.current()}>Spray it for me</button>
        </div>
      ) : (
        <Result car={car} entry={entry} score={score} saved={saved} guess={guess} heading={heading} sharing={sharing} onShare={share} onAgain={onAgain} onWrong={onWrong} />
      )}
    </div>
  );
}

function Result({ car, entry, score, saved, guess, heading, sharing, onShare, onAgain, onWrong }: Omit<Props, never> & { heading: string; sharing: string; onShare: () => void }) {
  const { catches } = useGarage();
  const now = summary(catches, findCar);
  const before = levelOf(now.xp - score.xp), after = levelOf(now.xp);
  const root = useRef<HTMLHeadingElement>(null);
  useEffect(() => root.current?.focus({ preventScroll: true }), []);

  return (
    <div className="result">
      <h1 ref={root} tabIndex={-1}>{heading}</h1>
      <p className="result-sub">
        {car.no ? `${dexNo(car)} of 151.` : "Not on the list of 151, so it gets its own page."} {engineLabel(car)}.
      </p>

      <ul className="tally">
        {score.lines.map((l, i) => <li key={l.label} style={{ animationDelay: `${i * 90}ms` }}><span>{l.label}</span><b>{l.xp}</b></li>)}
        {guess && !entry.calledIt && <li className="miss"><span>You called {guess}. It's a {car.make}.</span><b>0</b></li>}
        <li className="sum"><span>{after.level > before.level ? `Promoted to ${after.title}` : after.next ? `${(after.next.at - now.xp).toLocaleString("en")} XP to ${after.next.title}` : after.title}</span><b>{score.xp} XP</b></li>
      </ul>

      {entry.note && <p className="note">{entry.note}</p>}

      {entry.clues.length > 0 && (
        <div className="clues">
          <h2>What gave it away</h2>
          <ul>{entry.clues.map((c) => <li key={c}>{c}</li>)}</ul>
        </div>
      )}
      {score.isNew && car.facts[0] && <p className="fact">{car.facts[0]}</p>}
      {!saved && <p className="warn">This phone wouldn't save the card. Private browsing usually causes that; it will be gone when you close the tab.</p>}

      <div className="actions">
        <button className="btn btn-red" onClick={onAgain}>Find another</button>
        <button className="btn" onClick={onShare}>Share the card</button>
        <button className="btn" onClick={() => go("car", car.id, true)}>All about it</button>
      </div>
      <p role="status" className="quiet">{sharing}</p>
      <button className="link" onClick={onWrong}>That's not what it is</button>
    </div>
  );
}
