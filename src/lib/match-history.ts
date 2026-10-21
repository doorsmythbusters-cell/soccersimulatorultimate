import { z } from "zod";
import { strength, type MatchState } from "./engine";
import type { Nation } from "./nations";

const teamSchema = z.object({ id: z.string(), name: z.string(), short: z.string() });
const resultSchema = z.object({
  id: z.string(), at: z.number(), home: teamSchema, away: teamSchema,
  hs: z.number().int().nonnegative(), as: z.number().int().nonnegative(),
  pens: z.object({ h: z.number().int().nonnegative(), a: z.number().int().nonnegative() }).nullable(),
  disallowed: z.number().int().nonnegative(),
});
export type SavedMatch = z.infer<typeof resultSchema>;
export const HISTORY_KEY = "matchday-match-history-v1";
export const HISTORY_LIMIT = 200;

export function parseHistory(raw: string | null): SavedMatch[] {
  try {
    const parsed: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((r) => {
      const result = resultSchema.safeParse(r);
      return result.success ? [result.data] : [];
    }).slice(0, HISTORY_LIMIT);
  } catch { return []; }
}

export function appendHistory(history: SavedMatch[], result: SavedMatch): SavedMatch[] {
  return [result, ...history.filter((r) => r.id !== result.id)].slice(0, HISTORY_LIMIT);
}

export function savedResult(id: string, at: number, home: Nation, away: Nation, match: MatchState, pens: SavedMatch["pens"]): SavedMatch {
  const team = (n: Nation) => ({ id: n.id, name: n.name, short: n.short });
  return { id, at, home: team(home), away: team(away), hs: match.homeScore, as: match.awayScore, pens,
    disallowed: match.events.filter((e) => e.disallowed).length };
}

export function winner(r: SavedMatch): string | null {
  if (r.hs !== r.as) return r.hs > r.as ? r.home.id : r.away.id;
  if (r.pens && r.pens.h !== r.pens.a) return r.pens.h > r.pens.a ? r.home.id : r.away.id;
  return null;
}

export function rivalry(history: SavedMatch[], h: string, a: string) {
  const matches = history.filter((r) => (r.home.id === h && r.away.id === a) || (r.home.id === a && r.away.id === h));
  let homeWins = 0, awayWins = 0, draws = 0, homeGoals = 0, awayGoals = 0;
  for (const r of matches) {
    const w = winner(r);
    if (w === h) homeWins++;
    else if (w === a) awayWins++;
    else draws++;
    homeGoals += r.home.id === h ? r.hs : r.as;
    awayGoals += r.home.id === a ? r.hs : r.as;
  }
  const leader = matches[0] ? winner(matches[0]) : null;
  let streak = 0;
  if (leader) {
    for (const r of matches) { if (winner(r) !== leader) break; streak++; }
  }
  return { matches, homeWins, awayWins, draws, homeGoals, awayGoals, streak, leader };
}

export function balancedOpponent(all: Nation[], team: Nation, exclude?: string): Nation | undefined {
  const pool = all.filter((n) => n.id !== team.id && n.id !== exclude);
  return pool.sort((a, b) => Math.abs(strength(a) - strength(team)) - Math.abs(strength(b) - strength(team)))[0];
}