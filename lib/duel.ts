import { CARS, getCar, type Car, type Rarity } from "./dex";

export type DuelStat = "hp" | "top" | "sprint" | "kg" | "age";
export const DUEL_STATS: { id: DuelStat; label: string; wins: string }[] = [
  { id: "hp", label: "Power", wins: "most wins" },
  { id: "top", label: "Top speed", wins: "fastest wins" },
  { id: "sprint", label: "0–100 km/h", wins: "quickest wins" },
  { id: "kg", label: "Weight", wins: "lightest wins" },
  { id: "age", label: "Born", wins: "oldest wins" },
];

export const born = (car: Car) => Number(car.years.match(/\d{4}/)?.[0] ?? 2000);

/** Higher is always better. */
function merit(car: Car, s: DuelStat): number {
  switch (s) {
    case "hp": return car.stats.hp;
    case "top": return car.stats.top;
    case "sprint": return -(car.stats.sprint ?? 999);
    case "kg": return -car.stats.kg;
    case "age": return -born(car);
  }
}

/** 1: a wins, -1: b wins, 0: a tie. */
export const compare = (a: Car, b: Car, s: DuelStat) => Math.sign(merit(a, s) - merit(b, s));

const ranks = Object.fromEntries(
  DUEL_STATS.map(({ id }) => [id, CARS.map((c) => merit(c, id)).sort((x, y) => x - y)]),
) as Record<DuelStat, number[]>;

/** Share of the dex this car beats, 0–1. */
export function rank(car: Car, s: DuelStat): number {
  const list = ranks[s], m = merit(car, s);
  let lo = 0, hi = list.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid] < m) lo = mid + 1; else hi = mid; }
  return lo / list.length;
}

/** The House plays its strongest suit, most of the time. */
export function housePick(car: Car, random = Math.random): DuelStat {
  const sorted = [...DUEL_STATS].sort((a, b) => rank(car, b.id) - rank(car, a.id));
  return sorted[random() < 0.75 ? 0 : 1].id;
}

const pickFrom = <T,>(list: T[], random: () => number) => list[Math.floor(random() * list.length)];

/** Five rivals of about the same class as your hand, so it's always a contest. */
export function houseHand(yours: Car[], random = Math.random): Car[] {
  const hand: Car[] = [];
  for (const c of yours) {
    const r = Math.min(5, Math.max(1, c.rarity + (random() < 0.3 ? 1 : 0) - (random() < 0.3 ? 1 : 0))) as Rarity;
    const pool = CARS.filter((k) => k.rarity === r && !hand.includes(k) && !yours.includes(k));
    hand.push(pickFrom(pool, random));
  }
  return hand.sort(() => random() - 0.5);
}

/** Dealers lend you a car while yours is away. So do we. */
export function loaners(n: number, not: string[], random = Math.random): Car[] {
  const out: Car[] = [];
  while (out.length < n) {
    const c = pickFrom(CARS.filter((k) => k.rarity <= 3 && !not.includes(k.id) && !out.includes(k)), random);
    out.push(c);
  }
  return out;
}

/* A challenge is just a name and five dex numbers, so it fits in a link and needs no server. */

export interface Challenge { name: string; hand: Car[] }

export const encodeChallenge = (name: string, hand: Car[]) =>
  `${hand.map((c) => c.no.toString(36)).join(".")}~${name.replace(/[~/]/g, " ").trim().slice(0, 20)}`;

export function decodeChallenge(code: string): Challenge | null {
  const [nos, ...name] = code.split("~");
  const hand = nos.split(".").map((n) => CARS[parseInt(n, 36) - 1]).filter((c): c is Car => !!c && !!getCar(c.id));
  return hand.length === 5 && new Set(hand).size === 5 ? { name: name.join(" ").slice(0, 20) || "A friend", hand } : null;
}
