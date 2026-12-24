import type { PaintId } from "./art/paint";
import { CARS, FINISH, LAYOUT, SETS, isFarFromHome, type Car, type Region } from "./dex";
import type { Catch } from "./store";

type Find = (id: string) => Car | undefined;

export const dayOf = (t: number | Date = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const shift = (day: string, n: number) => {
  const [y, m, d] = day.split("-").map(Number);
  return dayOf(new Date(y, m - 1, d + n, 12));
};

/* ------------------------------------------------------------------ XP */

export interface Score {
  isNew: boolean;
  isNewPaint: boolean;
  farFromHome: boolean;
  hunts: Hunt[];
  lines: { label: string; xp: number }[];
  xp: number;
}

export function scoreCatch(
  car: Car,
  paint: PaintId,
  calledIt: boolean | null,
  region: Region | null,
  history: Catch[],
  find: Find,
  day = dayOf(),
): Score {
  const same = history.filter((c) => c.carId === car.id);
  const isNew = same.length === 0;
  const isNewPaint = !isNew && !same.some((c) => c.paint.id === paint);
  const farFromHome = isFarFromHome(car, region);
  const base = FINISH[car.rarity].xp;
  const lines: Score["lines"] = [];

  if (isNew) lines.push({ label: `${FINISH[car.rarity].name} finish`, xp: base });
  else if (isNewPaint) lines.push({ label: "New paint for this car", xp: Math.round((base * 0.4) / 5) * 5 });
  else if (same.some((c) => c.day === day && c.paint.id === paint)) lines.push({ label: "Seen today already", xp: 5 });
  else lines.push({ label: "Spotted again", xp: Math.max(10, Math.round((base * 0.15) / 5) * 5) });

  if (farFromHome) lines.push({ label: "A long way from home", xp: base });
  if (calledIt) lines.push({ label: "You called it", xp: 50 });

  const before = huntProgress(day, history, find);
  const probe = { carId: car.id, day, paint: { id: paint, hex: "" }, calledIt } as Catch;
  const hunts = before.filter((h) => !h.by && h.hunt.test(car, probe)).map((h) => h.hunt);
  for (const h of hunts) lines.push({ label: `Hunt: ${h.title}`, xp: h.xp });

  return { isNew, isNewPaint, farFromHome, hunts, lines, xp: lines.reduce((n, l) => n + l.xp, 0) };
}

/* -------------------------------------------------------------- Levels */

const LEVELS: [number, string][] = [
  [0, "Learner"], [150, "Provisional"], [450, "Sunday Driver"], [1000, "Regular"], [2000, "Spotter"],
  [3600, "Petrolhead"], [6000, "Road Scholar"], [10000, "Concours Judge"], [17000, "Archivist"], [30000, "Legend"],
];

export function levelOf(xp: number) {
  let i = 0;
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1][0]) i++;
  const next = LEVELS[i + 1];
  return {
    level: i + 1,
    title: LEVELS[i][1],
    next: next ? { title: next[1], at: next[0] } : null,
    progress: next ? (xp - LEVELS[i][0]) / (next[0] - LEVELS[i][0]) : 1,
  };
}

/* --------------------------------------------------------- Daily hunts */

export interface Hunt {
  id: string;
  title: string;
  hint: string;
  xp: number;
  /** Set when the hunt is about a colour, so the tile can show it. */
  paint?: PaintId;
  test: (car: Car, c: Catch) => boolean;
}

const colour = (paint: PaintId, title: string, hint: string, xp: number): Hunt => ({
  id: `paint-${paint}`, title, hint, xp, paint, test: (_, c) => c.paint.id === paint,
});
const from = (origin: Car["origin"], title: string, hint: string, xp: number): Hunt => ({
  id: `from-${origin}`, title, hint, xp, test: (car) => car.origin === origin,
});
const body = (bodies: Car["body"][], id: string, title: string, hint: string, xp: number): Hunt => ({
  id, title, hint, xp, test: (car) => bodies.includes(car.body),
});

const POOLS: [Hunt[], Hunt[], Hunt[]] = [
  [
    colour("white", "Something white", "One car in three is. Start warm.", 40),
    colour("black", "Something black", "Harder to photograph than to find.", 40),
    colour("silver", "Something silver", "The favourite colour of the 2000s.", 40),
    colour("grey", "Something grey", "Today's most fashionable non-colour.", 40),
    from("JP", "Something Japanese", "Toyota, Honda, Nissan, Mazda, Suzuki, Subaru…", 40),
    from("DE", "Something German", "VW counts. So does an old Beetle.", 40),
    body(["suv", "boxy"], "body-suv", "Something tall", "Any SUV or off-roader.", 40),
    body(["hatch", "micro", "kei"], "body-hatch", "Something small", "Any hatchback or city car.", 40),
  ],
  [
    colour("blue", "Something blue", "Navy counts. So does baby blue.", 80),
    colour("red", "Something red", "Check outside the supermarket.", 80),
    { id: "ev", title: "Something electric", hint: "No exhaust pipe, and usually no grille.", xp: 80, test: (car) => car.engine.layout === "EV" },
    body(["pickup", "keitruck", "van", "mpv"], "body-work", "Something that works for a living", "Pickups, vans and people carriers.", 80),
    from("KR", "Something Korean", "Hyundai, Kia or Genesis.", 80),
    from("US", "Something American", "Ford, Tesla, Jeep, Chevrolet, Dodge…", 80),
    from("FR", "Something French", "Renault, Peugeot, Citroën, Alpine.", 80),
    { id: "called", title: "Call one right", hint: "Name the badge before the scan comes back.", xp: 80, test: (_, c) => c.calledIt === true },
  ],
  [
    colour("yellow", "Something yellow", "Shout it before anyone else in the car does.", 150),
    colour("green", "Something green", "Rarer than you think. Try nice neighbourhoods.", 150),
    colour("orange", "Something orange", "Usually on something fun.", 150),
    colour("brown", "Something brown", "Nobody admits to choosing it.", 150),
    body(["roadster"], "body-roadster", "Something with no roof", "Best hunted when it's sunny.", 150),
    body(["wagon"], "body-wagon", "Something long", "Estates and wagons. Dogs optional.", 150),
    from("IT", "Something Italian", "A Fiat 500 is allowed.", 150),
    { id: "v8", title: "Eight cylinders or more", hint: "Listen before you look.", xp: 150, test: (car) => LAYOUT[car.engine.layout].cylinders >= 8 },
    { id: "candy", title: "Candy or Chrome", hint: "Any car with one of the two best finishes.", xp: 200, test: (car) => car.rarity >= 4 },
    { id: "old", title: "An old timer", hint: "Anything that stopped being made before 2000.", xp: 150, test: (car) => { const y = car.years.match(/\d{4}/g); return !/now/.test(car.years) && !!y && +y[y.length - 1] <= 2000; } },
  ],
];

function hash(s: string) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  return (h ^ (h >>> 15)) >>> 0;
}

/** The same three hunts for everyone, everywhere, on a given date. */
export const huntsFor = (day: string): Hunt[] => POOLS.map((pool, i) => pool[hash(`${day}/${i}`) % pool.length]);

export function huntProgress(day: string, catches: Catch[], find: Find) {
  const today = catches.filter((c) => c.day === day);
  return huntsFor(day).map((hunt) => ({
    hunt,
    by: today.find((c) => { const car = find(c.carId); return !!car && hunt.test(car, c); }) ?? null,
  }));
}

/* -------------------------------------------------------------- Streak */

/** Days in a row with a find. One missed day a week is forgiven: the handbrake was on. */
export function streakOf(catches: Catch[], today = dayOf()) {
  const days = new Set(catches.map((c) => c.day));
  let day = days.has(today) ? today : shift(today, -1);
  let count = 0, sinceSkip = 7;
  for (;;) {
    if (days.has(day)) { count++; sinceSkip++; }
    else if (count > 0 && sinceSkip >= 7 && days.has(shift(day, -1))) sinceSkip = 0;
    else break;
    day = shift(day, -1);
  }
  return count;
}

export const lastDays = (n: number, today = dayOf()) => Array.from({ length: n }, (_, i) => shift(today, i - n + 1));

/* ------------------------------------------------------------- Summary */

export function summary(catches: Catch[], find: Find) {
  const latest = new Map<string, Catch>();
  for (const c of catches) latest.set(c.carId, c);
  const core = [...latest.keys()].filter((id) => find(id)?.no).length;
  const guesses = catches.filter((c) => c.calledIt !== null);
  return {
    latest,
    core,
    offList: latest.size - core,
    xp: catches.reduce((n, c) => n + c.xp, 0),
    paints: new Set(catches.map((c) => c.paint.id)),
    makes: new Set([...latest.keys()].map((id) => find(id)?.make).filter(Boolean)).size,
    origins: new Set([...latest.keys()].map((id) => find(id)?.origin).filter(Boolean)).size,
    eye: guesses.length ? guesses.filter((c) => c.calledIt).length / guesses.length : null,
  };
}

/* -------------------------------------------------------- Endorsements */

export interface Badge { id: string; name: string; how: string; have: number; need: number }

export function badges(catches: Catch[], find: Find): Badge[] {
  const s = summary(catches, find);
  const cars = [...s.latest.keys()].map(find).filter((c): c is Car => !!c);
  const byDay = new Map<string, Catch[]>();
  for (const c of catches) byDay.set(c.day, [...(byDay.get(c.day) ?? []), c]);
  const most = (f: (cs: Catch[]) => number) => Math.max(0, ...[...byDay.values()].map(f));
  const hour = (c: Catch) => new Date(c.at).getHours();
  const huntDays = [...byDay.entries()].filter(([d, cs]) => huntProgress(d, cs, find).every((h) => h.by)).length;
  const setsDone = SETS.filter((t) => CARS.slice(t.from - 1, t.to).every((c) => s.latest.has(c.id))).length;

  const list: [string, string, string, number, number][] = [
    ["first", "Wet Paint", "Find your first car", catches.length, 1],
    ["ten", "Row of Ten", "Find 10 different cars", cars.length, 10],
    ["fifty", "Full Car Park", "Find 50 different cars", cars.length, 50],
    ["finish", "Every Finish", "Own a car in all five finishes", new Set(cars.map((c) => c.rarity)).size, 5],
    ["paint", "Paint Chart", "Find a car in all 12 colours", s.paints.size, 12],
    ["rainbow", "Rainbow Shift", "Find 5 colours in one day", most((cs) => new Set(cs.map((c) => c.paint.id)).size), 5],
    ["makes", "Badge Reader", "Find 15 different makes", s.makes, 15],
    ["world", "World Tour", "Find cars from 6 countries", s.origins, 6],
    ["eye", "Good Eye", "Call 10 cars right", catches.filter((c) => c.calledIt).length, 10],
    ["hunt", "Clean Sweep", "Finish all three hunts in a day", huntDays, 1],
    ["streak", "Daily Driver", "Find a car 7 days in a row", streakOf(catches), 7],
    ["night", "Night Shift", "Find a car between 10 pm and 4 am", catches.filter((c) => hour(c) >= 22 || hour(c) < 4).length, 1],
    ["volts", "High Voltage", "Find 5 electric cars", cars.filter((c) => c.engine.layout === "EV").length, 5],
    ["far", "Lost Tourist", "Find a car a long way from home", catches.filter((c) => c.farFromHome).length, 1],
    ["twins", "Matching Pair", "See the same car in 3 different colours", Math.max(0, ...cars.map((k) => new Set(catches.filter((c) => c.carId === k.id).map((c) => c.paint.id)).size)), 3],
    ["set", "Set Complete", "Finish any set in the dex", setsDone, 1],
  ];
  return list.map(([id, name, how, have, need]) => ({ id, name, how, have: Math.min(have, need), need }));
}

/* --------------------------------------------------------------- Units */

export function stat(car: Car, key: "hp" | "top" | "sprint" | "kg", units: "metric" | "imperial") {
  const v = car.stats[key];
  const n = (x: number) => Math.round(x).toLocaleString("en");
  switch (key) {
    case "hp": return { value: n(v!), unit: "hp", label: "Power" };
    case "top": return units === "imperial" ? { value: n(v! / 1.609344), unit: "mph", label: "Top speed" } : { value: n(v!), unit: "km/h", label: "Top speed" };
    case "sprint": return { value: v === null ? "Never" : v.toFixed(1), unit: v === null ? "" : "s", label: units === "imperial" ? "0–62 mph" : "0–100 km/h" };
    case "kg": return units === "imperial" ? { value: n(v! * 2.20462), unit: "lb", label: "Weight" } : { value: n(v!), unit: "kg", label: "Weight" };
  }
}
