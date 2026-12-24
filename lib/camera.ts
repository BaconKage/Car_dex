"use client";

/** The only way a picture gets into the app: a live frame from this phone's camera. */

export const isPhone = () =>
  typeof navigator !== "undefined" && navigator.maxTouchPoints > 0 && matchMedia("(pointer: coarse)").matches;

export type CameraProblem = "denied" | "missing" | "busy" | "insecure" | "virtual";

export class CameraError extends Error {
  constructor(public problem: CameraProblem) { super(problem); }
}

const VIRTUAL = /\b(obs|virtual|manycam|snap camera|xsplit|droidcam|iriun|epoccam|e2esoft|vcam)\b/i;

export interface Camera {
  stream: MediaStream;
  track: MediaStreamTrack;
  hasTorch: boolean;
  zoom: { min: number; max: number } | null;
  setTorch: (on: boolean) => Promise<void>;
  /** Uses the lens if it can. Returns the zoom that must still be done digitally. */
  setZoom: (z: number) => number;
  stop: () => void;
}

type Caps = MediaTrackCapabilities & { torch?: boolean; zoom?: { min: number; max: number } };

export async function openCamera(): Promise<Camera> {
  if (!window.isSecureContext) throw new CameraError("insecure");
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraError("missing");
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
  } catch (e) {
    const name = (e as DOMException).name;
    throw new CameraError(name === "NotAllowedError" || name === "SecurityError" ? "denied" : name === "NotReadableError" || name === "AbortError" ? "busy" : "missing");
  }
  const track = stream.getVideoTracks()[0];
  if (VIRTUAL.test(track.label)) {
    stream.getTracks().forEach((t) => t.stop());
    throw new CameraError("virtual");
  }
  const caps = (track.getCapabilities?.() ?? {}) as Caps;
  const zoom = caps.zoom && caps.zoom.max > 1 ? { min: Math.max(1, caps.zoom.min), max: caps.zoom.max } : null;
  const set = (c: object) => track.applyConstraints({ advanced: [c as MediaTrackConstraintSet] });
  return {
    stream,
    track,
    hasTorch: !!caps.torch,
    zoom,
    setTorch: async (on) => { try { await set({ torch: on }); } catch { /* some phones lie about having one */ } },
    setZoom: (z) => {
      if (!zoom) return z;
      const optical = Math.min(zoom.max, Math.max(zoom.min, z));
      set({ zoom: optical }).catch(() => {});
      return z / optical;
    },
    stop: () => stream.getTracks().forEach((t) => t.stop()),
  };
}

export interface Box { x: number; y: number; w: number; h: number }

const OUT = { w: 1280, h: 960 };

/**
 * Freeze the current frame, cropped 4:3 around the car.
 * The crop is both what gets identified and what goes on the card.
 */
export function takeShot(video: HTMLVideoElement, car: Box | null, digitalZoom: number): HTMLCanvasElement {
  const W = video.videoWidth, H = video.videoHeight;
  const seen = { w: W / digitalZoom, h: H / digitalZoom };
  let cx = W / 2, cy = H / 2;
  let w = Math.min(seen.w, (seen.h * 4) / 3);
  if (car) {
    cx = car.x + car.w / 2;
    cy = car.y + car.h / 2;
    w = Math.max(car.w * 1.28, ((car.h * 4) / 3) * 1.22, W * 0.2);
  }
  w = Math.min(w, W, (H * 4) / 3);
  const h = (w * 3) / 4;
  const x = Math.min(Math.max(cx - w / 2, 0), W - w);
  const y = Math.min(Math.max(cy - h / 2, 0), H - h);
  const c = document.createElement("canvas");
  c.width = Math.round(Math.min(OUT.w, w));
  c.height = Math.round((c.width * 3) / 4);
  const g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(video, x, y, w, h, 0, 0, c.width, c.height);
  return c;
}

export const toJpeg = (c: HTMLCanvasElement, q = 0.86) =>
  new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("encode"))), "image/jpeg", q));

export async function toCanvas(b: Blob): Promise<HTMLCanvasElement> {
  const img = await createImageBitmap(b);
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  c.getContext("2d")!.drawImage(img, 0, 0);
  img.close();
  return c;
}

/** Number plates and faces are smudged before a photo is saved or shared. */
export function smudge(c: HTMLCanvasElement, boxes: Box[]) {
  const g = c.getContext("2d")!;
  for (const b of boxes) {
    const pad = Math.max(3, b.h * 0.18);
    const x = Math.max(0, Math.floor(b.x - pad)), y = Math.max(0, Math.floor(b.y - pad));
    const w = Math.min(c.width - x, Math.ceil(b.w + pad * 2)), h = Math.min(c.height - y, Math.ceil(b.h + pad * 2));
    if (w < 2 || h < 2) continue;
    const t = document.createElement("canvas");
    t.width = Math.max(1, Math.min(5, Math.round(w / 12)));
    t.height = Math.max(1, Math.min(3, Math.round(h / 12)));
    t.getContext("2d")!.drawImage(c, x, y, w, h, 0, 0, t.width, t.height);
    g.imageSmoothingEnabled = true;
    g.drawImage(t, x, y, w, h);
  }
}
