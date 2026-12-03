// Pure league / group-stage logic (round robin, standings, group draw).
import type { Nation } from "./nations";
import { strength } from "./engine";

export const LEAGUE_KEY = "matchday-league-v1";
export const MAX_LEAGUE = 20;
export const GROUP_SIZE = 4;

export type Fixture = { homeId: string; awayId: string; day: number; hs?: number; as?: number };
export type Group = { name: string; ids: string[]; fixtures: Fixture[] };
export type League = { mode: "league" | "groups"; name: string; teams: Record<string, Nation>; groups: Group[]; createdAt: number };
export type Row = { id: string; p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number };

/** Circle-method round robin; doubleRound adds the return fixtures. */
export function roundRobin(ids: string[], doubleRound = false): Fixture[] {
  const t: (string | null)[] = [...ids];
  if (t.length % 2) t.push(null);
  const n = t.length, out: Fixture[] = [];
  for (let r = 0; r < n - 1; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = t[i], b = t[n - 1 - i];
      if (a && b) out.push(r % 2 ? { homeId: b, awayId: a, day: r + 1 } : { homeId: a, awayId: b, day: r + 1 });
    }
    t.splice(1, 0, t.pop()!);
  }
  if (doubleRound) out.push(...out.map((f) => ({ homeId: f.awayId, awayId: f.homeId, day: f.day + n - 1 })));
  return out;
}

export function standings(ids: string[], fixtures: Fixture[]): Row[] {
  const m = new Map(ids.map((id) => [id, { id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }]));
  for (const f of fixtures) {
    if (f.hs === undefined || f.as === undefined) continue;
    const h = m.get(f.homeId), a = m.get(f.awayId);
    if (!h || !a) continue;
    h.p++; a.p++; h.gf += f.hs; h.ga += f.as; a.gf += f.as; a.ga += f.hs;
    if (f.hs > f.as) { h.w++; a.l++; h.pts += 3; }
    else if (f.hs < f.as) { a.w++; h.l++; a.pts += 3; }
    else { h.d++; a.d++; h.pts++; a.pts++; }
  }
  return [...m.values()].sort((x, y) => y.pts - x.pts || y.gf - y.ga - (x.gf - x.ga) || y.gf - x.gf || x.id.localeCompare(y.id));
}

/** Snake-free pot draw: strongest teams spread one per group. */
export function drawGroups(nations: Nation[]): string[][] {
  const count = Math.max(1, Math.ceil(nations.length / GROUP_SIZE));
  const sorted = [...nations].sort((a, b) => strength(b) - strength(a));
  const groups: string[][] = Array.from({ length: count }, () => []);
  for (let pot = 0; pot * count < sorted.length; pot++) {
    const slice = sorted.slice(pot * count, pot * count + count).sort(() => Math.random() - 0.5);
    slice.forEach((n, i) => groups[i]!.push(n.id));
  }
  return groups;
}

export function createLeague(nations: Nation[], mode: League["mode"], name: string, doubleRound = false): League {
  if (nations.length < (mode === "groups" ? 4 : 2)) throw new Error(mode === "groups" ? "Pick at least 4 nations." : "Pick at least 2 nations.");
  if (mode === "league" && nations.length > MAX_LEAGUE) throw new Error(`Pick at most ${MAX_LEAGUE} nations.`);
  const teams = Object.fromEntries(nations.map((n) => [n.id, n]));
  const sets = mode === "league" ? [nations.map((n) => n.id)] : drawGroups(nations);
  const groups = sets.map((ids, i) => ({ name: mode === "league" ? "TABLE" : `GROUP ${String.fromCharCode(65 + i)}`, ids, fixtures: roundRobin(ids, doubleRound) }));
  return { mode, name, teams, groups, createdAt: Date.now() };
}

export const nextDay = (l: League) => {
  const days = l.groups.flatMap((g) => g.fixtures.filter((f) => f.hs === undefined).map((f) => f.day));
  return days.length ? Math.min(...days) : null;
};

/** Qualifies group winners, runners-up, and top 3rd-place teams to reach the next power-of-two bracket without byes. */
export function qualifiers(l: League): string[] {
  const tables = l.groups.map((g) => standings(g.ids, g.fixtures));
  const winners = tables.map((t) => t[0]?.id).filter((x): x is string => !!x);
  const runnersUp = tables.map((t) => t[1]?.id).filter((x): x is string => !!x);

  const topTwo = [...winners, ...runnersUp.reverse()];
  const targetSize = 2 ** Math.ceil(Math.log2(topTwo.length));
  const neededThirds = Math.max(0, targetSize - topTwo.length);

  if (neededThirds === 0) return topTwo;

  const thirds = tables
    .map((t) => t[2])
    .filter((row): row is NonNullable<typeof row> => !!row)
    .sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf);

  const bestThirdIds = thirds.slice(0, neededThirds).map((r) => r.id);
  return [...topTwo, ...bestThirdIds];
}
