import { describe, expect, it } from "vitest";
import { appendHistory, balancedOpponent, parseHistory, rivalry, type SavedMatch } from "@/lib/match-history";
import { NATIONS } from "@/lib/nations";
const result = (id: string, hs: number, as: number, reverse = false): SavedMatch => ({
  id, at: 1, home: { id: reverse ? "b" : "a", name: reverse ? "B" : "A", short: "H" },
  away: { id: reverse ? "a" : "b", name: reverse ? "A" : "B", short: "A" }, hs, as, pens: null, disallowed: 0,
});
describe("rivalry and rematches", () => {
  it("tracks head to head across swapped sides, counting penalty wins", () => {
    const r = rivalry([{ ...result("3", 1, 1), pens: { h: 5, a: 4 } }, result("2", 0, 2, true), result("1", 0, 0)], "a", "b");
    expect(r).toMatchObject({ homeWins: 2, awayWins: 0, draws: 1, homeGoals: 3, awayGoals: 1, leader: "a", streak: 2 });
  });
  it("a draw breaks a win streak", () => {
    expect(rivalry([result("2", 0, 0), result("1", 2, 0)], "a", "b").streak).toBe(0);
  });
  it("ignores matches against other opponents", () => {
    const m = result("1", 2, 0); m.away.id = "c";
    expect(rivalry([m], "a", "b").matches).toHaveLength(0);
  });
  it("deduplicates a completed game and keeps the newest 200 results", () => {
    const history = Array.from({ length: 200 }, (_, i) => result(String(i), 1, 0));
    const next = appendHistory(history, result("new", 2, 0));
    expect(next).toHaveLength(200); expect(next[0]?.id).toBe("new"); expect(next.some((m) => m.id === "199")).toBe(false);
    expect(appendHistory(next, result("new", 3, 0)).filter((m) => m.id === "new")).toHaveLength(1);
  });
  it("round trips results and rejects malformed saved entries", () => {
    const m = result("1", 2, 1);
    expect(parseHistory(JSON.stringify([m, { ...m, hs: -1 }]))).toEqual([m]);
    expect(parseHistory("bad json")).toEqual([]);
  });
  it("chooses the closest-strength available opponent without selecting self", () => {
    const team = NATIONS[0]; if (!team) throw new Error("Missing nation fixture");
    const clone = { ...team, id: "equal" }, excluded = { ...team, id: "excluded" };
    expect(balancedOpponent([team, clone, excluded], team, "excluded")?.id).toBe("equal");
    expect(balancedOpponent([team], team)).toBeUndefined();
  });
});