import type { PaintId } from "./art/paint";
import type { Car } from "./dex";

/** What the server says about a shot. Shared by the API route and the app. */

export interface Option {
  carId: string;
  label: string;
  /** What to look for on the real car to tell them apart. */
  tell: string;
}

/** Fractions of the shot, 0–1. */
export interface Region01 { x: number; y: number; w: number; h: number }

export interface Found {
  status: "car";
  carId: string;
  /** Present when the car isn't one of the 151. */
  offList: Car | null;
  confidence: "certain" | "likely" | "unsure";
  /** Best guess first. More than one entry means the player should choose. */
  options: Option[];
  generation: string | null;
  clues: string[];
  note: string;
  paint: { id: PaintId; hex: string };
  /** Number plates and faces, to be smudged before the photo is kept. */
  smudge: Region01[];
  demo?: true;
}

export interface Rejected {
  status: "rejected";
  reason: "screen" | "toy" | "nothing" | "unclear";
}

export type Verdict = Found | Rejected;

export type Failure = "no_key" | "limit" | "busy" | "bad_photo" | "offline";

export class IdentifyError extends Error {
  constructor(public failure: Failure) { super(failure); }
}

/** hint: the player says it's something else. The photo still has to agree. */
export async function identify(photo: Blob, hint?: string, signal?: AbortSignal): Promise<Verdict> {
  const body = new FormData();
  body.set("photo", photo, "shot.jpg");
  if (hint) body.set("hint", hint);
  let res: Response;
  try {
    res = await fetch("/api/identify", { method: "POST", body, signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new IdentifyError("offline");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new IdentifyError((data?.error as Failure) ?? "busy");
  return data as Verdict;
}
