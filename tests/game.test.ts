import { describe, expect, it } from "vitest";
import type { PaintId } from "@/lib/art/paint";
import { CARS, FINISH, getCar, type Car } from "@/lib/dex";
import { compare, decodeChallenge, encodeChallenge, houseHand, loaners, rank } from "@/lib/duel";
import { badges, dayOf, huntProgress, huntsFor, levelOf, scoreCatch, streakOf, summary } from "@/lib/game";
import type { Catch } from "@/lib/store";

const find = (id: string) => getCar(id);
const golf = getCar("vw-golf")!;
let n = 0;
const sighting = (carId: string, day: string, paint: PaintId = "blue", over: Partial<Catch> = {}): Catch => ({
  id: String(++n), carId, day, at: new Date(`${day}T12:00:00`).getTime(), photo: new Blob(), paint: { id: paint, hex: "#1f55b5" },
  generation: null, clues: [], note: "", calledIt: null, isNew: true, isNewPaint: false, farFromHome: false, region: null, xp: 50, ...over,
});
/** A paint none of that day's hunts could ask for, so hunts don't muddy the sums. */
const plain = (day: string, car: Car) => (["silver", "grey", "white", "black", "red", "blue"] as PaintId[]).filter((p) =>
  huntsFor(day).every((h) => !h.test(car, sighting(car.id, day, p))));

describe("scoring", () => {
  const day = "2026-03-02";
  const [p1, p2] = plain(day, golf);
  const score = (history: Catch[], paint: PaintId, called: boolean | null = null) => scoreCatch(golf, paint, called, null, history, find, day);

  it("pays most for a new car, less for a new colour, least for a repeat", () => {
    const fresh = score([], p1), paint = score([sighting("vw-golf", "2026-03-01", p2)], p1);
    const again = score([sighting("vw-golf", "2026-03-01", p1)], p1), spam = score([sighting("vw-golf", day, p1)], p1);
    expect(fresh.xp).toBe(FINISH[golf.rarity].xp);
    expect(fresh.isNew).toBe(true);
    expect(paint.isNewPaint).toBe(true);
    expect(fresh.xp).toBeGreaterThan(paint.xp);
    expect(paint.xp).toBeGreaterThan(again.xp);
    expect(again.xp).toBeGreaterThan(spam.xp);
  });

  it("pays for a right call, never charges for a wrong one", () => {
    const base = score([], p1).xp;
    expect(score([], p1, false).xp).toBe(base);
    expect(scoreCatch(golf, p1, true, null, [], find, day).lines).toContainEqual({ label: "You called it", xp: 50 });
  });

  it("adds up", () => {
    for (const car of CARS) {
      const s = scoreCatch(car, "red", true, "EU", [], find, day);
      expect(s.xp).toBe(s.lines.reduce((t, l) => t + l.xp, 0));
    }
  });
});

describe("hunts", () => {
  it("gives everyone the same three each day, and varies them", () => {
    expect(huntsFor("2026-05-01").map((h) => h.id)).toEqual(huntsFor("2026-05-01").map((h) => h.id));
    const year = Array.from({ length: 365 }, (_, i) => huntsFor(dayOf(new Date(2026, 0, 1 + i, 12))));
    for (const slot of [0, 1, 2]) expect(new Set(year.map((h) => h[slot].id)).size).toBeGreaterThanOrEqual(8);
    for (const [a, b, c] of year) expect(new Set([a.id, b.id, c.id]).size).toBe(3);
  });

  it("can always be completed by something in the dex", () => {
    const paints: PaintId[] = ["white", "black", "silver", "grey", "blue", "red", "yellow", "green", "orange", "brown"];
    for (let i = 0; i < 365; i++) for (const h of huntsFor(dayOf(new Date(2026, 0, 1 + i, 12)))) {
      expect(CARS.some((c) => paints.some((p) => h.test(c, sighting(c.id, "2026-01-01", p, { calledIt: true }))))).toBe(true);
    }
  });

  it("only counts today's finds", () => {
    const day = "2026-03-02", h = huntsFor(day)[0];
    const car = CARS.find((c) => h.test(c, sighting(c.id, day, h.paint ?? "red")))!;
    expect(huntProgress(day, [sighting(car.id, day, h.paint ?? "red")], find)[0].by).not.toBeNull();
    expect(huntProgress(day, [sighting(car.id, "2026-03-01", h.paint ?? "red")], find)[0].by).toBeNull();
  });
});

describe("streaks", () => {
  const on = (...days: number[]) => days.map((d) => sighting("vw-golf", dayOf(new Date(2026, 2, d, 12))));
  const today = "2026-03-20";
  it("counts days in a row, and today isn't lost until it's over", () => {
    expect(streakOf([], today)).toBe(0);
    expect(streakOf(on(20, 19, 18), today)).toBe(3);
    expect(streakOf(on(19, 18), today)).toBe(2);
    expect(streakOf(on(17, 16), today)).toBe(0);
  });
  it("forgives one missed day a week, not two", () => {
    expect(streakOf(on(20, 19, 17, 16), today)).toBe(4);
    expect(streakOf(on(20, 19, 16, 15), today)).toBe(2);
    expect(streakOf(on(20, 18, 16), today)).toBe(2);
  });
  it("crosses the end of a month", () => {
    expect(streakOf([sighting("vw-golf", "2026-03-01"), sighting("vw-golf", "2026-02-28")], "2026-03-01")).toBe(2);
  });
});

describe("levels, badges and totals", () => {
  it("climbs through every level", () => {
    expect(levelOf(0).title).toBe("Learner");
    expect(levelOf(149).level).toBe(1);
    expect(levelOf(150).level).toBe(2);
    expect(levelOf(1e9)).toMatchObject({ title: "Legend", next: null, progress: 1 });
  });
  it("starts with nothing earned and ends with a full dex", () => {
    expect(badges([], find).every((b) => b.have < b.need)).toBe(true);
    const all = CARS.map((c) => sighting(c.id, "2026-03-02"));
    expect(summary(all, find)).toMatchObject({ core: 151, offList: 0 });
    expect(badges(all, find).find((b) => b.id === "fifty")).toMatchObject({ have: 50, need: 50 });
  });
});

describe("duels", () => {
  it("knows a Veyron from a rickshaw", () => {
    const v = getCar("bugatti-veyron")!, r = getCar("bajaj-re")!;
    expect(compare(v, r, "hp")).toBe(1);
    expect(compare(v, r, "sprint")).toBe(1);
    expect(compare(v, r, "kg")).toBe(-1);
    expect(rank(v, "hp")).toBeGreaterThan(0.95);
  });
  it("round-trips a challenge through a link", () => {
    const hand = [1, 36, 99, 120, 151].map((i) => CARS[i - 1]);
    const back = decodeChallenge(encodeChallenge("Zoë / ~x", hand))!;
    expect(back.hand.map((c) => c.id)).toEqual(hand.map((c) => c.id));
    expect(back.name).not.toMatch(/[~/]/);
  });
  it("refuses broken links", () => {
    for (const bad of ["", "1.2.3", "1.1.1.1.1~x", "zz.zz.zz.zz.zz~x", "1.2.3.4.5.6~x", "%%%"]) expect(decodeChallenge(bad)).toBeNull();
  });
  it("always deals five different cars", () => {
    for (let i = 0; i < 200; i++) {
      const mine = loaners(5, []), house = houseHand(mine);
      expect(new Set([...mine, ...house].map((c) => c.id)).size).toBe(10);
    }
  });
});
