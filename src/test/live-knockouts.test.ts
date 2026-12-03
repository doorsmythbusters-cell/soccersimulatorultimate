import { describe, expect, it, vi } from "vitest";
import { newMatch, newShootout, shootoutStep, startExtraTime, tick, type ShootoutState } from "@/lib/engine";
import { NATIONS } from "@/lib/nations";

const fr = NATIONS.find((n) => n.id === "fr")!;
const ar = NATIONS.find((n) => n.id === "ar")!;

describe("watchable extra time", () => {
  it("continues the same match through both 15-minute periods to minute 120", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0.9);
    try {
      const fulltime = { ...newMatch(), minute: 90, phase: "fulltime" as const };
      let match = startExtraTime(fulltime, fr, ar);
      expect(match.minute).toBe(90);
      expect(match.phase).toBe("extraFirst");
      expect(match.events[0]?.text).toBe("Extra time begins!");
      const phases = new Set<string>([match.phase]);
      while (match.phase !== "fulltime") {
        match = tick(match, fr, ar);
        phases.add(match.phase);
      }
      expect(phases).toEqual(new Set(["extraFirst", "extraHalftime", "extraSecond", "fulltime"]));
      expect(match.minute).toBe(120);
      expect(match.aet).toBe(true);
    } finally {
      random.mockRestore();
    }
  });
});

describe("watchable penalty shootouts", () => {
  it("advances one kick at a time and finishes a 3-0 shootout after six kicks", () => {
    const values = [0.1, 0.9, 0.1, 0.9, 0.1, 0.9];
    const random = vi.spyOn(Math, "random").mockImplementation(() => values.shift() ?? 0.9);
    try {
      let shootout = newShootout();
      shootout = shootoutStep(shootout, fr, ar);
      expect(shootout.kicks).toEqual([{ side: "home", scored: true }]);
      expect(shootout.done).toBe(false);
      while (!shootout.done) shootout = shootoutStep(shootout, fr, ar);
      expect(shootout.kicks).toHaveLength(6);
      expect(shootout).toMatchObject({ homeScore: 3, awayScore: 0, winner: "home" });
    } finally {
      random.mockRestore();
    }
  });

  it("lets the away team answer in sudden death before deciding the winner", () => {
    const kicks = Array.from({ length: 10 }, (_, index): { side: "home" | "away"; scored: boolean } => ({ side: index % 2 === 0 ? "home" : "away", scored: false }));
    const level: ShootoutState = { kicks, homeScore: 0, awayScore: 0, done: false, winner: null };
    const random = vi.spyOn(Math, "random").mockReturnValueOnce(0.1).mockReturnValueOnce(0.9);
    try {
      const homeSixth = shootoutStep(level, fr, ar);
      expect(homeSixth.homeScore).toBe(1);
      expect(homeSixth.done).toBe(false);
      const awaySixth = shootoutStep(homeSixth, fr, ar);
      expect(awaySixth).toMatchObject({ homeScore: 1, awayScore: 0, done: true, winner: "home" });
    } finally {
      random.mockRestore();
    }
  });
});
