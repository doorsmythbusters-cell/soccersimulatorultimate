// Match engine ported from the original simulator, plus VAR disallowed goals.
import { FIFA_POINTS, pointsFromRating, type Nation } from "./nations";

export type Stats = {
  possession: number;
  shots: number;
  shotsOnTarget: number;
  corners: number;
  fouls: number;
  yellows: number;
  reds: number;
  offsides: number;
  passes: number;
  passAccuracy: number;
};

export type MatchEvent = {
  minute: number;
  extra?: number;
  type:
    | "kickoff"
    | "goal"
    | "save"
    | "chance"
    | "corner"
    | "foul"
    | "yellow"
    | "red"
    | "offside"
    | "halftime"
    | "fulltime"
    | "var";
  teamId?: string;
  text: string;
  /** goal under VAR review: ticks left before it is chalked off */
  varTicks?: number | undefined;
  disallowed?: boolean;
};

export type MatchState = {
  minute: number;
  homeScore: number;
  awayScore: number;
  events: MatchEvent[];
  home: Stats;
  away: Stats;
  phase: "first" | "halftime" | "second" | "extraFirst" | "extraHalftime" | "extraSecond" | "fulltime";
  added1: number;
  added2: number;
  extra: number;
  /** extra time was played (after a level 90 minutes) */
  aet?: boolean;
};

/** Chance that a scored goal is later chalked off by VAR. */
export const DISALLOW_CHANCE = 0.14;

const blankStats = (): Stats => ({
  possession: 50,
  shots: 0,
  shotsOnTarget: 0,
  corners: 0,
  fouls: 0,
  yellows: 0,
  reds: 0,
  offsides: 0,
  passes: 0,
  passAccuracy: 0,
});

/** Custom added-time distribution based on requested probabilities */
export function randomAddedTime(): number {
  const r = Math.random();
  if (r < 0.01) return 15 + Math.floor(Math.random() * 16); // 15-30 mins (1 in 100)
  if (r < 0.03) return 10 + Math.floor(Math.random() * 6);  // 10-15 mins (1 in 50)
  if (r < 0.13) return 6 + Math.floor(Math.random() * 5);   // 6-10 mins (1 in 10)
  if (r < 0.33) return 3 + Math.floor(Math.random() * 4);   // 3-6 mins (1 in 5)
  return 1 + Math.floor(Math.random() * 3);                 // 1-3 mins (1 in 1)
}

export function newMatch(): MatchState {
  return {
    minute: 0,
    homeScore: 0,
    awayScore: 0,
    events: [{ minute: 0, type: "kickoff", text: "The referee blows the whistle — we're underway!" }],
    home: blankStats(),
    away: blankStats(),
    phase: "first",
    added1: randomAddedTime(),
    added2: randomAddedTime(),
    extra: 0,
  };
}

const MISS = [
  "cuts inside and fires just wide of the far post!",
  "rises highest at the back post but heads over the bar!",
  "unleashes a thunderbolt from 25 yards — inches wide!",
  "breaks the offside trap but drags the shot across goal!",
  "curls one toward the top corner... just over!",
];
const SAVE = [
  "forces a brilliant diving save from the keeper!",
  "shoots low and hard — the keeper gets down well!",
  "headers on target but the keeper claws it away!",
  "tries the near post — strong hands from the goalkeeper!",
];
const GOAL = [
  "slots it calmly into the bottom corner! Clinical finish!",
  "smashes it home from close range after a goalmouth scramble!",
  "curls an absolute beauty into the top corner! Unstoppable!",
  "heads it powerfully past the keeper from the corner!",
  "rounds the keeper and taps into the empty net!",
];
const FOUL = [
  "wins a free kick after a late challenge in midfield.",
  "is brought down just outside the box — dangerous position.",
  "commits a tactical foul to stop the counterattack.",
];
const CORNER = ["wins a corner after a deflected shot.", "forces a corner with a dangerous cross."];
const OFFSIDE = ["is flagged offside — just a step too early.", "strays offside as the through ball is played."];
const VAR_REASONS = [
  "offside in the build-up",
  "a handball by the scorer",
  "a foul on the goalkeeper",
  "the ball went out of play before the cross",
];

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const rating = (n: Nation) => n.attack * 0.5 + n.defense * 0.3 + n.form * 0.2;

export function strength(n: Nation): number {
  return n.custom && /antarctica|ross dependency|little saint james/i.test(n.name)
    ? 100
    : (n.rankingPoints ?? FIFA_POINTS[n.flag] ?? pointsFromRating(rating(n)));
}

function goalRates(a: Nation, b: Nation) {
  const d = strength(a) - strength(b);
  const r = (x: number) => Math.max(0.015, Math.min(9.5, 1.35 * Math.exp(x / 400)));
  return { home: r(d), away: r(-d) };
}

/** Resolve pending VAR checks. force=true resolves all of them now. */
function resolveVar(s: MatchState, home: Nation, away: Nation, force: boolean) {
  for (const ev of s.events) {
    if (ev.type !== "goal" || ev.varTicks === undefined || ev.disallowed) continue;
    ev.varTicks -= 1;
    if (ev.varTicks > 0 && !force) continue;
    ev.varTicks = undefined;
    ev.disallowed = true;
    const isHome = ev.teamId === home.id;
    if (isHome) s.homeScore = Math.max(0, s.homeScore - 1);
    else s.awayScore = Math.max(0, s.awayScore - 1);
    const team = isHome ? home : away;
    s.events.unshift({
      minute: s.minute,
      extra: s.extra,
      type: "var",
      teamId: team.id,
      text: `VAR! ${team.name}'s goal is DISALLOWED for ${pick(VAR_REASONS)}.`,
    });
  }
}

export function tick(state: MatchState, home: Nation, away: Nation): MatchState {
  const s: MatchState = structuredClone(state);
  resolveVar(s, home, away, false);
  if (s.phase === "extraHalftime") {
    s.phase = "extraSecond";
    s.events.unshift({ minute: 105, type: "kickoff", text: "The second period of extra time begins!" });
    return s;
  }

  if (s.phase === "extraFirst" || s.phase === "extraSecond") {
    s.minute += 1;
    if (s.phase === "extraFirst" && s.minute > 105) {
      resolveVar(s, home, away, true);
      s.minute = 105;
      s.phase = "extraHalftime";
      s.events.unshift({ minute: 105, type: "halftime", text: `End of the first extra-time period: ${home.short} ${s.homeScore} - ${s.awayScore} ${away.short}` });
      return s;
    }
    if (s.phase === "extraSecond" && s.minute > 120) {
      resolveVar(s, home, away, true);
      s.minute = 120;
      s.phase = "fulltime";
      s.events.unshift({ minute: 120, type: "fulltime", text: `After extra time: ${home.name} ${s.homeScore} - ${s.awayScore} ${away.name}` });
      return s;
    }
  } else {
    if (s.phase === "first" && s.minute === 45) {
      if (s.extra === 0)
        s.events.unshift({
          minute: 45,
          type: "foul",
          text: `The fourth official signals ${s.added1} minute${s.added1 > 1 ? "s" : ""} of stoppage time.`,
        });
      s.extra += 1;
      if (s.extra > s.added1) {
        s.extra = 0;
        s.minute = 46;
      }
    } else if (s.phase === "second" && s.minute === 90) {
      if (s.extra === 0)
        s.events.unshift({ minute: 90, type: "foul", text: `The fourth official signals ${s.added2} minutes of stoppage time.` });
      s.extra += 1;
      if (s.extra > s.added2) {
        s.extra = 0;
        s.minute = 91;
      }
    } else s.minute += 1;

    if (s.minute === 46 && s.phase === "first") {
      resolveVar(s, home, away, true);
      s.phase = "halftime";
      s.events.unshift({ minute: 45, type: "halftime", text: `Half time: ${home.short} ${s.homeScore} - ${s.awayScore} ${away.short}` });
      return s;
    }
    if (s.phase === "halftime") {
      s.phase = "second";
      s.events.unshift({ minute: 46, type: "kickoff", text: "Back underway for the second half!" });
      return s;
    }
    if (s.minute > 90) {
      resolveVar(s, home, away, true);
      s.minute = 90;
      s.phase = "fulltime";
      s.events.unshift({ minute: 90, type: "fulltime", text: `Full time! ${home.name} ${s.homeScore} - ${s.awayScore} ${away.name}` });
      return s;
    }
  }

  const ra = rating(home), rb = rating(away);
  const g = goalRates(home, away);
  const total = g.home + g.away;
  const target = (1 / (1 + Math.exp(-(strength(home) - strength(away)) / 650))) * 100 + (Math.random() * 6 - 3);
  s.home.possession = Math.round((s.home.possession * 0.9 + target * 0.1) * 10) / 10;
  s.away.possession = Math.round((100 - s.home.possession) * 10) / 10;
  s.home.passes += Math.round(6 + Math.random() * 6);
  s.away.passes += Math.round(6 + Math.random() * 6);
  s.home.passAccuracy = Math.round(72 + ra / 5 + Math.random() * 4);
  s.away.passAccuracy = Math.round(72 + rb / 5 + Math.random() * 4);

  const d = Math.random();
  const side = Math.random() < g.home / total ? "home" : "away";
  const att = side === "home" ? home : away;
  const def = side === "home" ? away : home;
  const as = side === "home" ? s.home : s.away;
  const ds = side === "home" ? s.away : s.home;
  const shotP = Math.min(0.8, total / (96 * 0.6 * 0.38));

  if (d < shotP) {
    as.shots += 1;
    if (Math.random() < 0.6) {
      as.shotsOnTarget += 1;
      if (Math.random() < 0.38) {
        if (side === "home") s.homeScore += 1;
        else s.awayScore += 1;
        const ev: MatchEvent = { minute: s.minute, extra: s.extra, type: "goal", teamId: att.id, text: `GOAL! ${att.name} ${pick(GOAL)}` };
        if (Math.random() < DISALLOW_CHANCE) ev.varTicks = 2 + Math.floor(Math.random() * 2);
        s.events.unshift(ev);
      } else s.events.unshift({ minute: s.minute, type: "save", teamId: att.id, text: `${att.short} ${pick(SAVE)}` });
    } else s.events.unshift({ minute: s.minute, type: "chance", teamId: att.id, text: `${att.short} ${pick(MISS)}` });
  } else if (d < shotP + 0.045) {
    as.corners += 1;
    s.events.unshift({ minute: s.minute, type: "corner", teamId: att.id, text: `${att.short} ${pick(CORNER)}` });
  } else if (d < shotP + 0.115) {
    ds.fouls += 1;
    const r = Math.random();
    if (r < 0.12 && ds.reds === 0) {
      ds.reds += 1;
      s.events.unshift({ minute: s.minute, type: "red", teamId: def.id, text: `RED CARD! ${def.name} are down to ten men after a reckless challenge!` });
    } else if (r < 0.4) {
      ds.yellows += 1;
      s.events.unshift({ minute: s.minute, type: "yellow", teamId: def.id, text: `Yellow card for ${def.short} after a cynical foul.` });
    } else s.events.unshift({ minute: s.minute, type: "foul", teamId: def.id, text: `${def.short} ${pick(FOUL)}` });
  } else if (d < shotP + 0.14) {
    as.offsides += 1;
    s.events.unshift({ minute: s.minute, type: "offside", teamId: att.id, text: `${att.short} ${pick(OFFSIDE)}` });
  }
  return s;
}

export type ShootoutSide = "home" | "away";
export type PenaltyKick = { side: ShootoutSide; scored: boolean };
export type ShootoutState = {
  kicks: PenaltyKick[];
  homeScore: number;
  awayScore: number;
  done: boolean;
  winner: ShootoutSide | null;
};

export function newShootout(): ShootoutState {
  return { kicks: [], homeScore: 0, awayScore: 0, done: false, winner: null };
}

/** Advance exactly one kick, including early finishes and sudden death. */
export function shootoutStep(state: ShootoutState, home: Nation, away: Nation): ShootoutState {
  if (state.done) return state;
  const side: ShootoutSide = state.kicks.length % 2 === 0 ? "home" : "away";
  const nation = side === "home" ? home : away;
  const probability = 0.7 + (nation.attack - 70) / 400;
  const scored = Math.random() < probability;
  const kicks = [...state.kicks, { side, scored }];
  const homeKicks = kicks.filter((k) => k.side === "home").length;
  const awayKicks = kicks.length - homeKicks;
  const homeScore = state.homeScore + Number(side === "home" && scored);
  const awayScore = state.awayScore + Number(side === "away" && scored);
  const homeRemaining = Math.max(0, 5 - homeKicks);
  const awayRemaining = Math.max(0, 5 - awayKicks);
  const decidedEarly = homeKicks <= 5 && awayKicks <= 5 && (homeScore > awayScore + awayRemaining || awayScore > homeScore + homeRemaining);
  const suddenDeath = homeKicks >= 5 && awayKicks >= 5 && homeKicks === awayKicks && homeScore !== awayScore;
  const done = decidedEarly || suddenDeath;
  return {
    kicks,
    homeScore,
    awayScore,
    done,
    winner: done ? (homeScore > awayScore ? "home" : "away") : null,
  };
}

export function penalties(a: Nation, b: Nation) {
  let shootout = newShootout();
  while (!shootout.done) shootout = shootoutStep(shootout, a, b);
  return { h: shootout.homeScore, a: shootout.awayScore };
}

/** Start a watchable 30-minute extra-time period without resetting the match. */
export function startExtraTime(state: MatchState, home: Nation, away: Nation): MatchState {
  const s = structuredClone(state);
  resolveVar(s, home, away, true);
  s.minute = 90;
  s.extra = 0;
  s.phase = "extraFirst";
  s.aet = true;
  s.events.unshift({ minute: 90, type: "kickoff", text: "Extra time begins!" });
  return s;
}

/** Simulate extra time instantly for quick results; live screens use startExtraTime + tick. */
export function applyExtraTime(state: MatchState, home: Nation, away: Nation): MatchState {
  let s = startExtraTime(state, home, away);
  while (s.phase !== "fulltime") s = tick(s, home, away);
  return s;
}

/** Play a whole match instantly. */
export function quickSim(home: Nation, away: Nation): MatchState {
  let s = newMatch();
  while (s.phase !== "fulltime") s = tick(s, home, away);
  return s;
}

export const minuteLabel = (e: { minute: number; extra?: number }) => `${e.minute}${e.extra ? `+${e.extra}` : ""}′`;

// ---------- Records ----------
export type RecordEntry = { opponent: string; scored: number; conceded: number; pensFor?: number | undefined; pensAgainst?: number | undefined };
export type Records = Record<string, { win?: RecordEntry; loss?: RecordEntry }>;
export const RECORDS_KEY = "matchday-simulated-records-v2";

const validEntry = (e: unknown): e is RecordEntry => {
  if (!e || typeof e !== "object") return false;
  const t = e as RecordEntry;
  return typeof t.opponent === "string" && Number.isSafeInteger(t.scored) && Number.isSafeInteger(t.conceded);
};

export function parseRecords(raw: string | null): Records {
  if (!raw) return {};
  try {
    const t = JSON.parse(raw);
    if (!t || typeof t !== "object" || Array.isArray(t)) return {};
    const out: Records = {};
    for (const [k, v] of Object.entries(t as Record<string, { win?: unknown; loss?: unknown }>)) {
      if (!v || typeof v !== "object") continue;
      out[k] = { ...(validEntry(v.win) ? { win: v.win } : {}), ...(validEntry(v.loss) ? { loss: v.loss } : {}) };
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * Update biggest win/loss. A draw decided on penalties counts as a win for
 * the shootout winner and a loss for the loser (margin 0, ranked below any
 * real-margin result, tie-broken by goals then shootout margin).
 */
export function updateRecords(
  rec: Records,
  home: Nation,
  away: Nation,
  hs: number,
  as: number,
  pens?: { h: number; a: number } | null,
): Records {
  if (![hs, as].every((x) => Number.isSafeInteger(x) && x >= 0)) return rec;
  if (hs === as && !pens) return rec;
  const out = { ...rec };
  const sides: [Nation, Nation, number, number, number | undefined, number | undefined][] = [
    [home, away, hs, as, pens?.h, pens?.a],
    [away, home, as, hs, pens?.a, pens?.h],
  ];
  for (const [team, opp, f, a, pf, pa] of sides) {
    const won = f !== a ? f > a : (pf ?? 0) > (pa ?? 0);
    const kind = won ? "win" : "loss";
    const entry: RecordEntry = { opponent: opp.name, scored: f, conceded: a, ...(f === a ? { pensFor: pf, pensAgainst: pa } : {}) };
    const cur = rec[team.id]?.[kind];
    if (!cur || isBetter(entry, cur, kind)) out[team.id] = { ...out[team.id], [kind]: entry };
  }
  return out;
}

function isBetter(n: RecordEntry, c: RecordEntry, kind: "win" | "loss") {
  const nm = Math.abs(n.scored - n.conceded), cm = Math.abs(c.scored - c.conceded);
  if (nm !== cm) return nm > cm;
  const ng = kind === "win" ? n.scored : n.conceded, cg = kind === "win" ? c.scored : c.conceded;
  if (ng !== cg) return ng > cg;
  const np = Math.abs((n.pensFor ?? 0) - (n.pensAgainst ?? 0)), cp = Math.abs((c.pensFor ?? 0) - (c.pensAgainst ?? 0));
  return np > cp;
}

export const recordLabel = (e?: RecordEntry) =>
  e
    ? `${e.scored}–${e.conceded}${e.pensFor !== undefined ? ` (${e.pensFor}–${e.pensAgainst} pens)` : ""} vs ${e.opponent}`
    : "No result yet";
