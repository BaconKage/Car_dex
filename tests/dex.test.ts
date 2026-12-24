import { describe, expect, it } from "vitest";
import { BODIES } from "@/lib/art/bodies";
import { geometry } from "@/lib/art/geometry";
import { PAINTS, bodyStops, familyOf } from "@/lib/art/paint";
import { CARS, SETS, engineLabel, isFarFromHome, regionOfZone } from "@/lib/dex";

describe("the dex", () => {
  it("has 151 cars, numbered in order, with unique ids", () => {
    expect(CARS).toHaveLength(151);
    expect(CARS.map((c) => c.no)).toEqual(CARS.map((_, i) => i + 1));
    expect(new Set(CARS.map((c) => c.id)).size).toBe(151);
    expect(new Set(CARS.map((c) => `${c.make} ${c.model}`)).size).toBe(151);
  });

  it("puts every car in exactly one set", () => {
    expect(SETS[0].from).toBe(1);
    expect(SETS.at(-1)!.to).toBe(151);
    SETS.slice(1).forEach((s, i) => expect(s.from).toBe(SETS[i].to + 1));
  });

  it.each(CARS.map((c) => [c.id, c] as const))("%s is complete and plausible", (_, c) => {
    expect(BODIES[c.body]).toBeDefined();
    expect(c.dim[0]).toBeGreaterThan(2200);
    expect(c.dim[0]).toBeLessThan(6500);
    expect(c.dim[1]).toBeGreaterThan(1000);
    expect(c.dim[1]).toBeLessThan(2500);
    expect(c.stats.hp).toBeGreaterThan(0);
    expect(c.stats.top).toBeGreaterThan(20);
    expect(c.stats.kg).toBeGreaterThan(250);
    expect(c.facts.length).toBeGreaterThanOrEqual(2);
    expect(c.tell).toMatch(/[.!?]$/);
    c.facts.forEach((f) => expect(f).toMatch(/[.!?"”)]$/));
    expect(c.years).toMatch(/\d{4}/);
    expect(c.engine.litres === null).toBe(c.engine.layout === "EV");
    expect(engineLabel(c)).not.toMatch(/undefined|null/);
    const g = geometry(c);
    expect([g.body, ...g.glass, ...g.doors].join(" ")).not.toMatch(/NaN|undefined/);
  });

  it("keeps each stock paint in its own family", () => {
    for (const p of PAINTS) expect(familyOf(p.hex)).toBe(p.id);
    for (const p of PAINTS) for (const r of [1, 2, 3, 4, 5] as const) for (const [, c] of bodyStops(p.hex, r)) expect(c).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("works out the region from the time zone, and stays quiet when unsure", () => {
    expect(regionOfZone("Asia/Kolkata")).toBe("IN");
    expect(regionOfZone("America/Los_Angeles")).toBe("NA");
    expect(regionOfZone("Europe/London")).toBe("EU");
    expect(regionOfZone("America/Sao_Paulo")).toBeNull();
    expect(regionOfZone("UTC")).toBeNull();
    const rickshaw = CARS.find((c) => c.id === "bajaj-re")!;
    expect(isFarFromHome(rickshaw, "NA")).toBe(true);
    expect(isFarFromHome(rickshaw, "IN")).toBe(false);
    expect(isFarFromHome(rickshaw, null)).toBe(false);
  });
});
