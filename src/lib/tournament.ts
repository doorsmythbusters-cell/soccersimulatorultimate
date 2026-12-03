import type { Nation } from "./nations";
import { strength } from "./engine";

export const MAX_TEAMS = 10000;
export const TOURNAMENT_SAVE_KEY = "matchday-tournament-v1";

export type TResult = { hs: number; as: number; pens: { h: number; a: number } | null; disallowed: number };
export type TMatch = { id: string; homeId: string | null; awayId: string | null; result?: TResult; winnerId?: string | null };
export type Tournament = {
  name: string;
  teams: Record<string, Nation>;
  rounds: TMatch[][];
  createdAt: number;
};

const nextPow2 = (n: number) => 2 ** Math.ceil(Math.log2(Math.max(2, n)));

/** Standard bracket order so seed 1 and 2 can only meet in the final. */
export function seedOrder(size: number): number[] {
  let order = [1, 2];
  while (order.length < size) {
    const n = order.length * 2 + 1;
    order = order.flatMap((s) => [s, n - s]);
  }
  return order;
}

export function roundName(teamsInRound: number) {
  if (teamsInRound === 2) return "FINAL";
  if (teamsInRound === 4) return "SEMI-FINALS";
  if (teamsInRound === 8) return "QUARTER-FINALS";
  return `ROUND OF ${teamsInRound}`;
}

export function createTournament(nations: Nation[], seeding: "ranked" | "random" | "fixed", name = "World Cup"): Tournament {
  if (nations.length < 2) throw new Error("Pick at least 2 nations.");
  if (nations.length > MAX_TEAMS) throw new Error(`Pick at most ${MAX_TEAMS} nations.`);
  const seeded =
    seeding === "fixed" ? [...nations] : seeding === "ranked" ? [...nations].sort((a, b) => strength(b) - strength(a)) : [...nations].sort(() => Math.random() - 0.5);
  const size = nextPow2(seeded.length);
  const order = seedOrder(size);
  const slot = (seed: number) => seeded[seed - 1]?.id ?? null; // null = bye
  const first: TMatch[] = [];
  for (let i = 0; i < size; i += 2) first.push({ id: `r0-${i / 2}`, homeId: slot(order[i]!), awayId: slot(order[i + 1]!) });
  const rounds: TMatch[][] = [first];
  for (let r = 1, n = size / 4; n >= 1; r++, n /= 2)
    rounds.push(Array.from({ length: n }, (_, i) => ({ id: `r${r}-${i}`, homeId: null, awayId: null })));
  const t: Tournament = { name, teams: Object.fromEntries(nations.map((n) => [n.id, n])), rounds, createdAt: Date.now() };
  return resolveByes(t);
}

/** Byes advance automatically. */
function resolveByes(t: Tournament): Tournament {
  for (const m of t.rounds[0]!) {
    if (m.winnerId !== undefined) continue;
    if (m.homeId && !m.awayId) m.winnerId = m.homeId;
    else if (!m.homeId && m.awayId) m.winnerId = m.awayId;
    else if (!m.homeId && !m.awayId) m.winnerId = null;
  }
  propagate(t);
  return t;
}

function propagate(t: Tournament) {
  for (let r = 0; r < t.rounds.length - 1; r++) {
    t.rounds[r]!.forEach((m, i) => {
      if (m.winnerId === undefined) return;
      const next = t.rounds[r + 1]![Math.floor(i / 2)]!;
      if (i % 2 === 0) next.homeId = m.winnerId;
      else next.awayId = m.winnerId;
    });
  }
}

export function isPlayable(m: TMatch) {
  return !!m.homeId && !!m.awayId && m.winnerId === undefined;
}

export function recordResult(t: Tournament, matchId: string, res: TResult): Tournament {
  const copy: Tournament = structuredClone(t);
  const m = copy.rounds.flat().find((x) => x.id === matchId);
  if (!m || !m.homeId || !m.awayId) return t;
  m.result = res;
  m.winnerId =
    res.hs !== res.as ? (res.hs > res.as ? m.homeId : m.awayId) : res.pens && res.pens.h > res.pens.a ? m.homeId : m.awayId;
  propagate(copy);
  return copy;
}

export function nextPlayable(t: Tournament): TMatch | undefined {
  for (const r of t.rounds) {
    const m = r.find(isPlayable);
    if (m) return m;
  }
  return undefined;
}

export function champion(t: Tournament): Nation | null {
  const f = t.rounds[t.rounds.length - 1]![0]!;
  return f.winnerId ? (t.teams[f.winnerId] ?? null) : null;
}

export function currentRoundIndex(t: Tournament) {
  const i = t.rounds.findIndex((r) => r.some(isPlayable));
  return i === -1 ? t.rounds.length - 1 : i;
}
