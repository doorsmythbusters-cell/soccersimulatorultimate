import { describe, expect, it, vi } from "vitest";
import { NATIONS } from "@/lib/nations";
import { DISALLOW_CHANCE, newMatch, tick, quickSim, updateRecords } from "@/lib/engine";
import { MAX_TEAMS, champion, createTournament, nextPlayable, recordResult } from "@/lib/tournament";

const fr = NATIONS.find((n) => n.id === "fr")!;
const ar = NATIONS.find((n) => n.id === "ar")!;

describe("records count penalty results", () => {
  it("a draw won on penalties counts as a win for the winner and a loss for the loser", () => {
    const r = updateRecords({}, fr, ar, 1, 1, { h: 4, a: 3 });
    expect(r[fr.id]!.win).toMatchObject({ opponent: "Argentina", scored: 1, conceded: 1, pensFor: 4, pensAgainst: 3 });
    expect(r[ar.id]!.loss).toMatchObject({ opponent: "France", pensFor: 3, pensAgainst: 4 });
  });
  it("a plain draw without penalties is not recorded", () => {
    expect(updateRecords({}, fr, ar, 2, 2)).toEqual({});
  });
  it("a penalty win does not replace a real-margin win", () => {
    const r1 = updateRecords({}, fr, ar, 3, 0);
    const r2 = updateRecords(r1, fr, ar, 0, 0, { h: 5, a: 4 });
    expect(r2[fr.id]!.win).toMatchObject({ scored: 3, conceded: 0 });
  });
});

describe("disallowed goals", () => {
  it("use the reduced 14% chance", () => {
    expect(DISALLOW_CHANCE).toBe(0.14);
  });
  it.each([0.139, 0.14])("applies the VAR boundary at %s and reverses only reviewed goals", (chance) => {
    const initial = newMatch();
    let call = 0;
    const random = vi.spyOn(Math, "random").mockImplementation(() => call++ === 10 ? chance : 0.1);
    try {
      const scored = tick(initial, fr, ar);
      const goal = scored.events.find((e) => e.type === "goal");
      expect(goal).toBeDefined();
      expect(scored.homeScore + scored.awayScore).toBe(1);
      expect(goal?.varTicks !== undefined).toBe(chance < 0.14);
      random.mockReturnValue(0.9);
      const resolved = tick(tick(scored, fr, ar), fr, ar);
      expect(resolved.homeScore + resolved.awayScore).toBe(chance < 0.14 ? 0 : 1);
      expect(resolved.events.some((e) => e.disallowed)).toBe(chance < 0.14);
    } finally {
      random.mockRestore();
    }
  });
  it("happen, and never count in the final score", () => {
    let seen = 0;
    for (let i = 0; i < 400; i++) {
      const m = quickSim(fr, ar);
      const valid = (id: string) => m.events.filter((e) => e.type === "goal" && e.teamId === id && !e.disallowed).length;
      expect(m.homeScore).toBe(valid(fr.id));
      expect(m.awayScore).toBe(valid(ar.id));
      seen += m.events.filter((e) => e.disallowed).length;
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe("tournament", () => {
  it("allows up to 10,000 nations and rejects more", () => {
    expect(MAX_TEAMS).toBe(10000);
    expect(createTournament(NATIONS.slice(0, 64), "ranked").rounds[0]).toHaveLength(32);
    const many = Array.from({ length: 10001 }, (_, i) => ({ ...NATIONS[0]!, id: `x${i}` }));
    expect(() => createTournament(many, "ranked")).toThrow();
  });
  it("gives byes and crowns one champion", () => {
    let t = createTournament(NATIONS.slice(0, 5), "ranked");
    let m;
    while ((m = nextPlayable(t))) t = recordResult(t, m.id, { hs: 1, as: 1, pens: { h: 5, a: 4 }, disallowed: 0 });
    expect(champion(t)).not.toBeNull();
  });
});

describe("screenshot flags", () => {
  it("covers all 297 nations from the original photos", async () => {
    const { PHOTO_FLAGS } = await import("@/lib/nations");
    expect(Object.keys(PHOTO_FLAGS)).toHaveLength(297);
    expect(PHOTO_FLAGS["x-aarhus"]).toMatch(/^\/__l5e\/assets-v1\//);
  });
});
