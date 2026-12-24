"use client";

import type { ObjectDetector } from "@mediapipe/tasks-vision";
import type { Box } from "./camera";

/**
 * A small object detector that runs on the phone. It finds the car in the
 * viewfinder, so we can frame it, crop to it, and avoid paying to identify a
 * photo of the pavement. It also spots cars that are only on a screen.
 */

const VEHICLES = ["car", "truck", "bus"];
const SCREENS = ["tv", "laptop", "cell phone"];

let loading: Promise<ObjectDetector | null> | null = null;

export function loadDetector(): Promise<ObjectDetector | null> {
  return (loading ??= (async () => {
    try {
      quietInfoLogs();
      const { FilesetResolver, ObjectDetector } = await import("@mediapipe/tasks-vision");
      const files = await FilesetResolver.forVisionTasks("/mediapipe");
      return await ObjectDetector.createFromOptions(files, {
        baseOptions: { modelAssetPath: "/models/efficientdet_lite0.tflite", delegate: "CPU" },
        runningMode: "VIDEO",
        scoreThreshold: 0.35,
        maxResults: 12,
        categoryAllowlist: [...VEHICLES, ...SCREENS],
      });
    } catch (e) {
      console.warn("Car detector unavailable; the shutter still works.", e);
      loading = null;
      return null;
    }
  })());
}

/** MediaPipe prints progress notes as errors, which sets off Next's dev overlay. */
function quietInfoLogs() {
  if (process.env.NODE_ENV === "production") return;
  const real = console.error;
  console.error = (...a: unknown[]) => { if (!String(a[0]).startsWith("INFO:")) real(...a); };
}

export interface Sight { car: Box | null; onScreen: boolean }

const area = (b: Box) => b.w * b.h;
const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

export function look(detector: ObjectDetector, video: HTMLVideoElement, digitalZoom: number): Sight {
  const W = video.videoWidth, H = video.videoHeight;
  const found = detector.detectForVideo(video, performance.now()).detections.flatMap((d) => {
    const c = d.categories[0], b = d.boundingBox;
    return c && b ? [{ name: c.categoryName, score: c.score, box: { x: b.originX, y: b.originY, w: b.width, h: b.height } }] : [];
  });
  let best: { box: Box; rank: number } | null = null;
  for (const f of found) {
    if (!VEHICLES.includes(f.name)) continue;
    const { box } = f;
    if (box.w < (W / digitalZoom) * 0.12) continue;
    // Prefer the big one in the middle: that's the one being pointed at.
    const dx = Math.abs(box.x + box.w / 2 - W / 2) / (W / digitalZoom), dy = Math.abs(box.y + box.h / 2 - H / 2) / (H / digitalZoom);
    if (dx > 0.5 || dy > 0.5) continue;
    const rank = f.score * Math.sqrt(area(box) / (W * H)) * (1.4 - dx - dy);
    if (!best || rank > best.rank) best = { box, rank };
  }
  const car = best?.box ?? null;
  const onScreen = !!car && found.some((f) => SCREENS.includes(f.name) && f.score > 0.45 && overlap(car, f.box) > area(car) * 0.8 && area(f.box) > area(car) * 1.05);
  return { car, onScreen };
}
