import { describe, expect, it } from "vitest";
import { roundRobin, standings, createLeague, qualifiers } from "@/lib/league";
import { NATIONS } from "@/lib/nations";

describe("league", () => {
  it("everyone plays everyone once", () => {
    const f = roundRobin(["a", "b", "c", "d", "e"]);
    expect(f.length).toBe(10);
  });
  it("home & away doubles fixtures", () => expect(roundRobin(["a", "b", "c", "d"], true).length).toBe(12));
  it("win = 3 pts, draw = 1", () => {
    const t = standings(["a", "b", "c"], [{ homeId: "a", awayId: "b", day: 1, hs: 2, as: 0 }, { homeId: "b", awayId: "c", day: 2, hs: 1, as: 1 }]);
    expect(t.map((r) => [r.id, r.pts])).toEqual([["a", 3], ["c", 1], ["b", 1]]);
  });
  it("32 nations make 8 groups of 4 and 16 qualifiers", () => {
    const l = createLeague(NATIONS.slice(0, 32), "groups", "WC");
    expect(l.groups.length).toBe(8);
    expect(l.groups.every((g) => g.ids.length === 4)).toBe(true);
    expect(qualifiers(l).length).toBe(16);
  });
});
