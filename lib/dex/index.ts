import { CARS } from "./cars";
import type { Car, CarSet, Layout, Origin, Rarity, Region } from "./types";

export * from "./types";
export { CARS };

export const SETS: CarSet[] = [
  { id: "daily", name: "Daily Drivers", blurb: "The cars that make up traffic.", from: 1, to: 17 },
  { id: "school", name: "School Run", blurb: "Tall, sensible, everywhere.", from: 18, to: 29 },
  { id: "mud", name: "Mud & Muck", blurb: "Built for places without roads.", from: 30, to: 41 },
  { id: "plug", name: "Plugged In", blurb: "Listen for the ones you can't hear.", from: 42, to: 53 },
  { id: "board", name: "Boardroom", blurb: "Look at who's in the back.", from: 54, to: 64 },
  { id: "hatch", name: "Hot Hatch Club", blurb: "Shopping cars with a temper.", from: 65, to: 74 },
  { id: "sun", name: "Rising Sun", blurb: "Japan's greatest hits.", from: 75, to: 89 },
  { id: "muscle", name: "Big Displacement", blurb: "You'll hear them first.", from: 90, to: 98 },
  { id: "sunday", name: "Sunday Best", blurb: "They come out when the sun does.", from: 99, to: 110 },
  { id: "poster", name: "Poster Cars", blurb: "Off the bedroom wall, on the road.", from: 111, to: 120 },
  { id: "old", name: "Old Timers", blurb: "Still going.", from: 121, to: 133 },
  { id: "odd", name: "Oddballs", blurb: "Somebody approved these.", from: 134, to: 143 },
  { id: "uni", name: "Unicorns", blurb: "You may never see one.", from: 144, to: 151 },
];

const byId = new Map(CARS.map((c) => [c.id, c]));
export const getCar = (id: string): Car | undefined => byId.get(id);
export const setOf = (car: Car): CarSet | undefined =>
  car.no ? SETS.find((s) => car.no >= s.from && car.no <= s.to) : undefined;

/** Rarity is a paint finish, not a colour code: the scarcer the car, the better the paint. */
export const FINISH: Record<Rarity, { name: string; blurb: string; xp: number }> = {
  1: { name: "Solid", blurb: "You'll see a few today", xp: 50 },
  2: { name: "Metallic", blurb: "One or two a day", xp: 100 },
  3: { name: "Pearl", blurb: "Worth crossing the road for", xp: 250 },
  4: { name: "Candy", blurb: "A story to tell", xp: 600 },
  5: { name: "Chrome", blurb: "Once in a lifetime", xp: 1500 },
};

export const ORIGIN: Record<Origin, string> = {
  JP: "Japan", DE: "Germany", US: "United States", GB: "Britain", FR: "France", IT: "Italy",
  IN: "India", KR: "South Korea", SE: "Sweden", CZ: "Czechia", RO: "Romania", CN: "China", AT: "Austria",
};

export const LAYOUT: Record<Layout, { name: string; cylinders: number }> = {
  S1: { name: "single", cylinders: 1 },
  I2: { name: "twin", cylinders: 2 },
  F2: { name: "flat-twin", cylinders: 2 },
  I3: { name: "three-cylinder", cylinders: 3 },
  I4: { name: "four-cylinder", cylinders: 4 },
  I6: { name: "straight-six", cylinders: 6 },
  F4: { name: "flat-four", cylinders: 4 },
  F6: { name: "flat-six", cylinders: 6 },
  F12: { name: "flat-twelve", cylinders: 12 },
  V6: { name: "V6", cylinders: 6 },
  V8: { name: "V8", cylinders: 8 },
  V8F: { name: "flat-plane V8", cylinders: 8 },
  V10: { name: "V10", cylinders: 10 },
  V12: { name: "V12", cylinders: 12 },
  W12: { name: "W12", cylinders: 12 },
  W16: { name: "W16", cylinders: 16 },
  R2: { name: "twin-rotor", cylinders: 2 },
  EV: { name: "electric", cylinders: 0 },
};

export function engineLabel({ engine }: Pick<Car, "engine">): string {
  if (engine.layout === "EV") return "Electric";
  const size = engine.litres ? `${engine.litres.toFixed(1)}-litre ` : "";
  const boost = engine.boost ? `${engine.boost} ` : "";
  const s = `${size}${boost}${LAYOUT[engine.layout].name}`;
  return s[0].toUpperCase() + s.slice(1);
}

/** "Golf", but "Peugeot 208": a bare number needs its make. */
export const shortName = (car: Car) => (/^\d+$/.test(car.model) ? `${car.make} ${car.model}` : car.model);

export const dexNo = (car: Car) => (car.no ? String(car.no).padStart(3, "0") : "Off-list");

/**
 * Roughly where the phone is, from its time zone alone. No location permission,
 * no IP lookup. null when we can't be sure, and then nobody gets a bonus.
 */
export function regionOfZone(zone: string): Region | null {
  if (/^Asia\/(Kolkata|Calcutta)$/.test(zone)) return "IN";
  if (zone === "Asia/Tokyo") return "JP";
  if (/^(Australia\/|Pacific\/Auckland$)/.test(zone)) return "OC";
  if (/^(Europe\/|Atlantic\/(Reykjavik|Canary|Madeira|Azores)$)/.test(zone) && !/Moscow|Minsk|Volgograd|Samara|Saratov|Kirov|Astrakhan|Ulyanovsk/.test(zone)) return "EU";
  if (/^America\/(New_York|Detroit|Chicago|Denver|Boise|Phoenix|Los_Angeles|Anchorage|Toronto|Vancouver|Edmonton|Winnipeg|Halifax|Regina|Montreal|St_Johns|Mexico_City|Monterrey|Tijuana|Indiana\/|Kentucky\/)/.test(zone)) return "NA";
  if (/^Asia\/(Dubai|Singapore|Hong_Kong|Shanghai|Taipei|Seoul|Bangkok|Kuala_Lumpur|Jakarta|Manila|Ho_Chi_Minh|Saigon|Riyadh|Qatar|Kuwait|Karachi|Dhaka|Colombo|Kathmandu)$/.test(zone)) return "AS";
  return null;
}

/** True when this car isn't normally sold where it was spotted. */
export const isFarFromHome = (car: Car, region: Region | null) =>
  !!region && !car.offList && !car.regions.includes("WW") && !car.regions.includes(region);
