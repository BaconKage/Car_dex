"use client";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { useSyncExternalStore } from "react";
import type { PaintId } from "./art/paint";
import { getCar, type Car, type Region } from "./dex";

/** One sighting. Everything lives on the phone; nothing here is uploaded. */
export interface Catch {
  id: string;
  carId: string;
  at: number;
  /** Local calendar day, YYYY-MM-DD. */
  day: string;
  photo: Blob;
  paint: { id: PaintId; hex: string };
  /** The version Claude thinks it is, e.g. "Mk7, 2013–2020". */
  generation: string | null;
  /** What gave it away in this photo. */
  clues: string[];
  /** One line about this particular car. */
  note: string;
  /** null: no guess was made. */
  calledIt: boolean | null;
  isNew: boolean;
  isNewPaint: boolean;
  farFromHome: boolean;
  region: Region | null;
  xp: number;
  demo?: true;
}

/** Taken with no signal. Kept until it can be identified. */
export interface Undeveloped {
  id: string;
  at: number;
  photo: Blob;
}

export interface Profile {
  name: string;
  welcomed: boolean;
  sound: boolean;
  units: "metric" | "imperial";
  duelsWon: number;
  duelsLost: number;
}

export interface State {
  ready: boolean;
  /** Oldest first. */
  catches: Catch[];
  offList: Record<string, Car>;
  undeveloped: Undeveloped[];
  profile: Profile;
}

interface Schema extends DBSchema {
  catches: { key: string; value: Catch };
  offList: { key: string; value: Car };
  undeveloped: { key: string; value: Undeveloped };
  meta: { key: string; value: Profile };
}

const EMPTY: State = {
  ready: false,
  catches: [],
  offList: {},
  undeveloped: [],
  profile: { name: "", welcomed: false, sound: true, units: "metric", duelsWon: 0, duelsLost: 0 },
};

let state = EMPTY;
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useGarage = () => useSyncExternalStore(subscribe, () => state, () => EMPTY);
export const garage = () => state;

let dbp: Promise<IDBPDatabase<Schema>> | null = null;
const db = () =>
  (dbp ??= openDB<Schema>("cardex", 1, {
    upgrade(d) {
      d.createObjectStore("catches", { keyPath: "id" });
      d.createObjectStore("offList", { keyPath: "id" });
      d.createObjectStore("undeveloped", { keyPath: "id" });
      d.createObjectStore("meta");
    },
  }));

export async function load() {
  if (state.ready) return;
  const lang = typeof navigator === "undefined" ? "" : navigator.language;
  const profile: Profile = { ...EMPTY.profile, units: /-(US|GB)$/i.test(lang) ? "imperial" : "metric" };
  try {
    const d = await db();
    const [catches, offList, undeveloped, saved] = await Promise.all([
      d.getAll("catches"), d.getAll("offList"), d.getAll("undeveloped"), d.get("meta", "profile"),
    ]);
    set({
      ready: true,
      catches: catches.sort((a, b) => a.at - b.at),
      offList: Object.fromEntries(offList.map((c) => [c.id, c])),
      undeveloped: undeveloped.sort((a, b) => a.at - b.at),
      profile: { ...profile, ...saved },
    });
  } catch {
    // Private browsing can refuse IndexedDB. Play on; the collection just won't outlive the tab.
    set({ ready: true, profile });
  }
}

/** Returns false if the phone refused to save it. */
async function write(fn: (d: IDBPDatabase<Schema>) => Promise<unknown>): Promise<boolean> {
  try {
    await fn(await db());
    return true;
  } catch {
    return false;
  }
}

export async function addCatch(c: Catch, offList?: Car): Promise<boolean> {
  set({
    catches: [...state.catches, c],
    offList: offList ? { ...state.offList, [offList.id]: offList } : state.offList,
  });
  // Ask the browser not to evict the collection. It may say no; that's fine.
  void navigator.storage?.persist?.().catch(() => {});
  return write(async (d) => {
    const tx = d.transaction(["catches", "offList"], "readwrite");
    if (offList) await tx.objectStore("offList").put(offList);
    await tx.objectStore("catches").put(c);
    await tx.done;
  });
}

export async function removeCatch(id: string) {
  set({ catches: state.catches.filter((c) => c.id !== id) });
  await write((d) => d.delete("catches", id));
}

export async function keepForLater(photo: Blob): Promise<boolean> {
  const u: Undeveloped = { id: crypto.randomUUID(), at: Date.now(), photo };
  set({ undeveloped: [...state.undeveloped, u] });
  return write((d) => d.put("undeveloped", u));
}

export async function dropUndeveloped(id: string) {
  set({ undeveloped: state.undeveloped.filter((u) => u.id !== id) });
  await write((d) => d.delete("undeveloped", id));
}

export async function saveProfile(patch: Partial<Profile>) {
  const profile = { ...state.profile, ...patch };
  set({ profile });
  await write((d) => d.put("meta", profile, "profile"));
}

export const findCar = (id: string): Car | undefined => getCar(id) ?? state.offList[id];

/* ---- Backup: browsers may clear site data, and phones get replaced ---- */

const toB64 = (b: Blob) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result as string);
    r.onerror = () => no(r.error);
    r.readAsDataURL(b);
  });

export async function exportBackup(): Promise<Blob> {
  const catches = await Promise.all(state.catches.map(async (c) => ({ ...c, photo: await toB64(c.photo) })));
  return new Blob([JSON.stringify({ app: "cardex", v: 1, catches, offList: state.offList, profile: state.profile })], { type: "application/json" });
}

/** Merges a backup into this phone. Returns how many sightings were added. */
export async function importBackup(file: Blob): Promise<number> {
  const data = JSON.parse(await file.text());
  if (data?.app !== "cardex" || data.v !== 1 || !Array.isArray(data.catches)) throw new Error("not a backup");
  const have = new Set(state.catches.map((c) => c.id));
  const known = new Set([...Object.keys(state.offList), ...Object.keys(data.offList ?? {})]);
  const fresh: Catch[] = [];
  for (const c of data.catches) {
    if (typeof c?.id !== "string" || have.has(c.id) || !(getCar(c.carId) || known.has(c.carId))) continue;
    if (typeof c.photo !== "string" || !c.photo.startsWith("data:image/")) continue;
    fresh.push({ ...c, photo: await (await fetch(c.photo)).blob() });
  }
  const offList = { ...data.offList, ...state.offList } as Record<string, Car>;
  const ok = await write(async (d) => {
    const tx = d.transaction(["catches", "offList"], "readwrite");
    for (const c of fresh) await tx.objectStore("catches").put(c);
    for (const c of Object.values(offList)) await tx.objectStore("offList").put(c);
    await tx.done;
  });
  if (!ok) throw new Error("could not save");
  set({ catches: [...state.catches, ...fresh].sort((a, b) => a.at - b.at), offList });
  return fresh.length;
}
