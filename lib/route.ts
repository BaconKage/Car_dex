"use client";

import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { calm } from "./feel";

export interface Route { name: "dex" | "hunts" | "duel" | "licence" | "scan" | "car" | "develop"; arg: string }
const NAMES = ["dex", "hunts", "duel", "licence", "scan", "car", "develop"];
const HOME: Route = { name: "dex", arg: "" };

let current: Route = HOME;
let lastCar = "";
let depth = 0;
const listeners = new Set<() => void>();
const scroll = new Map<string, number>();
let started = false;

function read(): Route {
  const [, name = "", ...rest] = location.hash.split("/");
  return NAMES.includes(name) ? { name: name as Route["name"], arg: decodeURIComponent(rest.join("/")) } : HOME;
}
const keyOf = (r: Route) => `${r.name}/${r.arg}`;

function commit(back: boolean) {
  const from = current;
  scroll.set(keyOf(from), window.scrollY);
  current = read();
  if (from.name === "car") lastCar = from.arg;
  flushSync(() => listeners.forEach((l) => l()));
  window.scrollTo({ top: back ? (scroll.get(keyOf(current)) ?? 0) : 0, behavior: "instant" });
}

function change(back: boolean) {
  const focus = () => document.querySelector<HTMLElement>("[data-heading]")?.focus({ preventScroll: true });
  if (!document.startViewTransition || calm()) {
    commit(back);
    focus();
    return;
  }
  const t = document.startViewTransition(() => commit(back));
  t.ready.catch(() => {});
  t.finished.finally(focus);
}

function start() {
  if (started) return;
  started = true;
  history.scrollRestoration = "manual";
  current = read();
  addEventListener("popstate", () => { depth = Math.max(0, depth - 1); change(true); });
}

const subscribe = (l: () => void) => {
  start();
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useRoute = () => useSyncExternalStore(subscribe, () => current, () => HOME);
export const lastCarOpened = () => lastCar;

export function go(name: Route["name"], arg = "", replace = false) {
  const url = `#/${name}${arg ? `/${encodeURIComponent(arg)}` : ""}`;
  if (replace) history.replaceState(null, "", url);
  else { history.pushState(null, "", url); depth++; }
  change(false);
}

/** Back if there's somewhere to go back to, otherwise to the dex. */
export function back() {
  if (depth > 0) history.back();
  else go("dex", "", true);
}

/** Morph a tile's drawing into the big one on the car page. */
export function openCar(id: string, art?: Element | null) {
  document.querySelectorAll<HTMLElement>("[data-morph]").forEach((e) => { e.style.viewTransitionName = ""; });
  // Only one element may carry the name, and the last car opened may still have it.
  for (const el of document.querySelectorAll<HTMLElement>("[data-morph]")) el.style.viewTransitionName = "";
  if (art instanceof HTMLElement) art.style.viewTransitionName = "car";
  go("car", id);
}
