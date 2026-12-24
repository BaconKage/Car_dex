"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CameraError, isPhone, openCamera, takeShot, type Box, type Camera, type CameraProblem } from "@/lib/camera";
import { loadDetector, look } from "@/lib/detect";
import { buzz, calm } from "@/lib/feel";
import { back } from "@/lib/route";
import { sfx, unlockAudio } from "@/lib/sound";
import { Develop } from "./Develop";
import { CloseIcon, TorchIcon } from "./Icons";
import { QrPanel } from "./Landing";

const PROBLEMS: Record<CameraProblem, { title: string; body: string }> = {
  denied: { title: "The camera is switched off for this site", body: "Allow the camera in your browser's site settings, then come back. On iPhone: tap the icon beside the address, then Website Settings." },
  missing: { title: "No camera found", body: "Open this page in Safari or Chrome. Browsers inside other apps often can't use the camera." },
  busy: { title: "Another app is using the camera", body: "Close it, then try again." },
  insecure: { title: "This page isn't secure", body: "Cameras only work over https. Check the address starts with https://." },
  virtual: { title: "That's a virtual camera", body: "Cardex only takes live pictures from a real phone camera." },
};

const ZOOMS = [1, 2, 3];

export function Scanner() {
  const [phone, setPhone] = useState<boolean | null>(null);
  const [shot, setShot] = useState<HTMLCanvasElement | null>(null);
  useEffect(() => setPhone(isPhone()), []);

  if (phone === null) return <div className="booth" />;
  if (!phone) return <div className="booth booth-message"><QrPanel /><button className="btn" onClick={back}>Back</button></div>;
  if (shot) return <Develop shot={shot} onAgain={() => setShot(null)} />;
  return <Viewfinder onShot={setShot} />;
}

function Viewfinder({ onShot }: { onShot: (c: HTMLCanvasElement) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const cam = useRef<Camera | null>(null);
  const digital = useRef(1);
  const target = useRef<{ box: Box; at: number } | null>(null);
  const [state, setState] = useState<"starting" | "live" | CameraProblem>("starting");
  const [attempt, setAttempt] = useState(0);
  const [locked, setLocked] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [torch, setTorch] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [flash, setFlash] = useState(false);

  /* Camera on while this screen is open and the page is visible. */
  useEffect(() => {
    let gone = false;
    const stop = () => { cam.current?.stop(); cam.current = null; };
    const start = async () => {
      if (cam.current || gone) return;
      try {
        const c = await openCamera();
        if (gone || document.hidden) { c.stop(); return; }
        cam.current = c;
        const v = video.current!;
        v.srcObject = c.stream;
        await v.play().catch(() => {});
        setState("live");
        c.track.addEventListener("ended", () => { if (cam.current === c) { stop(); setState("busy"); } });
      } catch (e) {
        if (!gone) setState(e instanceof CameraError ? e.problem : "missing");
      }
    };
    const visible = () => { if (document.hidden) stop(); else void start(); };
    void start();
    document.addEventListener("visibilitychange", visible);
    return () => { gone = true; document.removeEventListener("visibilitychange", visible); stop(); };
  }, [attempt]);

  /* Look for a car a few times a second, and glide the tape towards it on every frame. */
  useEffect(() => {
    if (state !== "live") return;
    let raf = 0, timer = 0, dead = false, wasLocked = false;
    let shown: { l: number; t: number; w: number; h: number } | null = null;
    void loadDetector().then((d) => {
      if (!d || dead) return;
      const scan = () => {
        if (dead) return;
        const v = video.current;
        const t0 = performance.now();
        if (v && v.readyState >= 2 && v.videoWidth) {
          try {
            const s = look(d, v, digital.current);
            if (s.car) target.current = { box: s.car, at: t0 };
            setOnScreen(s.onScreen);
          } catch { /* a dropped frame is fine */ }
        }
        // Rest at least as long as the work took, so slow phones stay smooth.
        timer = window.setTimeout(scan, Math.max(110, (performance.now() - t0) * 1.5));
      };
      scan();
    });
    const paint = () => {
      raf = requestAnimationFrame(paint);
      const v = video.current, f = frame.current;
      if (!v || !f || !v.videoWidth) return;
      const fresh = target.current && performance.now() - target.current.at < 700 ? target.current.box : null;
      if (!fresh && target.current) target.current = null;
      if (!!fresh !== wasLocked) {
        wasLocked = !!fresh;
        setLocked(wasLocked);
        if (wasLocked) { sfx.lock(); buzz(12); }
      }
      if (!fresh) { shown = null; return; }
      // Video pixels to screen pixels: object-fit cover, plus any digital zoom.
      const sw = v.clientWidth, sh = v.clientHeight;
      const k = Math.max(sw / v.videoWidth, sh / v.videoHeight) * digital.current;
      const l = sw / 2 + (fresh.x - v.videoWidth / 2) * k, t = sh / 2 + (fresh.y - v.videoHeight / 2) * k;
      const want = { l: Math.max(10, l), t: Math.max(70, t), w: 0, h: 0 };
      want.w = Math.min(sw - 10, l + fresh.w * k) - want.l;
      want.h = Math.min(sh - 180, t + fresh.h * k) - want.t;
      const ease = calm() ? 1 : 0.22;
      shown = shown ? { l: shown.l + (want.l - shown.l) * ease, t: shown.t + (want.t - shown.t) * ease, w: shown.w + (want.w - shown.w) * ease, h: shown.h + (want.h - shown.h) * ease } : want;
      f.style.transform = `translate(${shown.l.toFixed(1)}px, ${shown.t.toFixed(1)}px)`;
      f.style.width = `${Math.max(60, shown.w).toFixed(1)}px`;
      f.style.height = `${Math.max(50, shown.h).toFixed(1)}px`;
    };
    raf = requestAnimationFrame(paint);
    return () => { dead = true; cancelAnimationFrame(raf); clearTimeout(timer); };
  }, [state]);

  const pickZoom = useCallback((z: number) => {
    setZoom(z);
    digital.current = cam.current?.setZoom(z) ?? z;
    if (video.current) video.current.style.transform = digital.current > 1.01 ? `scale(${digital.current})` : "";
  }, []);

  const shoot = () => {
    const v = video.current;
    if (!v?.videoWidth || state !== "live" || flash) return;
    unlockAudio();
    sfx.shutter();
    buzz(25);
    const shot = takeShot(v, target.current?.box ?? null, digital.current);
    setFlash(true);
    setTimeout(() => onShot(shot), calm() ? 0 : 160);
  };

  const problem = state !== "starting" && state !== "live" ? PROBLEMS[state] : null;

  return (
    <div className="booth viewfinder">
      <video ref={video} playsInline muted autoPlay aria-label="Live camera" hidden={!!problem} />
      <div ref={frame} className="tape" data-on={locked} aria-hidden="true"><i /><i /><i /><i /></div>
      {flash && <div className="flash" />}

      <div className="finder-top">
        <button className="round" onClick={back} aria-label="Close camera"><CloseIcon /></button>
        {state === "live" && (
          <p className="finder-hint" role="status">
            {onScreen ? "That looks like a screen. Real cars only." : locked ? "Got one. Shoot." : "Point at a car"}
          </p>
        )}
        {cam.current?.hasTorch ? (
          <button className="round" aria-pressed={torch} aria-label="Torch" onClick={() => { void cam.current?.setTorch(!torch); setTorch(!torch); }}><TorchIcon on={torch} /></button>
        ) : <span className="round-gap" />}
      </div>

      {problem && (
        <div className="booth-message">
          <h1 data-heading tabIndex={-1}>{problem.title}</h1>
          <p>{problem.body}</p>
          <button className="btn btn-red" onClick={() => { setState("starting"); setAttempt((n) => n + 1); }}>Try again</button>
        </div>
      )}

      {!problem && (
        <div className="finder-bottom">
          <div className="zooms" role="group" aria-label="Zoom">
            {ZOOMS.map((z) => <button key={z} aria-pressed={zoom === z} onClick={() => pickZoom(z)}>{z}×</button>)}
          </div>
          <button className="shutter" data-ready={locked} onClick={shoot} disabled={state !== "live"} aria-label="Take the shot"><span /></button>
          <p className="safety">On foot or in the passenger seat only.</p>
        </div>
      )}
    </div>
  );
}
