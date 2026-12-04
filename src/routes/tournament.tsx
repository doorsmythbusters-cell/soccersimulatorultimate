import { Flag } from "@/components/sim/Flag";
import { Button } from "@/components/ui/button";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { GlassDock } from "@/components/sim/GlassDock";
import { flagSrc, type Nation } from "@/lib/nations";
import { applyExtraTime, penalties, quickSim, strength, updateRecords, type Records } from "@/lib/engine";
import {
  MAX_TEAMS,
  champion,
  createTournament,
  currentRoundIndex,
  isPlayable,
  recordResult,
  roundName,
  type TMatch,
  type TResult,
  type Tournament,
  TOURNAMENT_SAVE_KEY,
} from "@/lib/tournament";
import { loadRecords, saveRecords, useCustomNations } from "@/lib/sim-store";
import { NationPicker } from "@/components/sim/NationPicker";
import { LiveMatch } from "@/components/sim/LiveMatch";
import { appendHistory, parseHistory, HISTORY_KEY as MATCH_HISTORY_KEY } from "@/lib/match-history";

export const Route = createFileRoute("/tournament")({
  head: () => ({
    meta: [
      { title: "Tournament Mode — Matchday Sim" },
      { name: "description", content: "Build a knockout tournament with up to 10,000 nations, watch every match live or simulate rounds instantly." },
      { property: "og:title", content: "Tournament Mode — Matchday Sim" },
      { property: "og:description", content: "Up to 10,000 nations, knockout bracket, penalties and VAR." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TournamentPage,
});

const SAVE_KEY = TOURNAMENT_SAVE_KEY;
const HISTORY_KEY = "matchday-champions-v1";
type Champ = { name: string; flag: string; tournament: string; teams: number; at: number };

function TournamentPage() {
  const { all } = useCustomNations();
  const [selected, setSelected] = useState<Nation[]>([]);
  const [picking, setPicking] = useState(false);
  const [seeding, setSeeding] = useState<"ranked" | "random">("ranked");
  const [name, setName] = useState("World Cup");
  const [t, setT] = useState<Tournament | null>(null);
  const [view, setView] = useState(0);
  const [watching, setWatching] = useState<TMatch | null>(null);
  const [records, setRecords] = useState<Records>({});
  const [history, setHistory] = useState<Champ[]>([]);
  const [err, setErr] = useState("");

  useEffect(() => {
    setRecords(loadRecords());
    try {
      const s = localStorage.getItem(SAVE_KEY);
      if (s) {
        const parsed = JSON.parse(s) as Tournament;
        setT(parsed);
        setView(currentRoundIndex(parsed));
      }
      setHistory(JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]"));
    } catch {
      /* ignore */
    }
  }, []);
  const persist = (nt: Tournament | null) => {
    setT(nt);
    try {
      if (nt) localStorage.setItem(SAVE_KEY, JSON.stringify(nt));
      else localStorage.removeItem(SAVE_KEY);
    } catch {
      /* ignore */
    }
  };

  const toggle = (n: Nation) =>
    setSelected((s) => (s.some((x) => x.id === n.id) ? s.filter((x) => x.id !== n.id) : s.length >= MAX_TEAMS ? s : [...s, n]));
  const fillRandom = (count: number) => {
    const ids = new Set(selected.map((s) => s.id));
    const pool = all.filter((n) => !ids.has(n.id)).sort(() => Math.random() - 0.5);
    setSelected([...selected, ...pool].slice(0, count));
  };
  const fillTop = (count: number) => setSelected([...all].sort((a, b) => strength(b) - strength(a)).slice(0, count));

  const start = () => {
    try {
      setErr("");
      const nt = createTournament(selected, seeding, name.trim() || "World Cup");
      persist(nt);
      setView(currentRoundIndex(nt));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't start");
    }
  };

  const apply = (base: Tournament, m: TMatch, res: TResult, rec: Records) => {
    const home = m.homeId ? base.teams[m.homeId] : undefined, away = m.awayId ? base.teams[m.awayId] : undefined;
    if (!home || !away) return { t: base, rec };
    if (!watching) {
      try {
        const team = (n: Nation) => ({ id: n.id, name: n.name, short: n.short });
        const entry = { id: crypto.randomUUID(), at: Date.now(), home: team(home), away: team(away), ...res };
        localStorage.setItem(MATCH_HISTORY_KEY, JSON.stringify(appendHistory(parseHistory(localStorage.getItem(MATCH_HISTORY_KEY)), entry)));
      } catch { /* optional local history */ }
    }
    const r = updateRecords(rec, home, away, res.hs, res.as, res.pens);
    return { t: recordResult(base, m.id, res), rec: r };
  };
  const finishWith = (nt: Tournament, rec: Records) => {
    setRecords(rec);
    saveRecords(rec);
    persist(nt);
    const c = champion(nt);
    if (c && !champion(t!)) {
      const h = [{ name: c.name, flag: flagSrc(c), tournament: nt.name, teams: Object.keys(nt.teams).length, at: Date.now() }, ...history].slice(0, 20);
      setHistory(h);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(h));
      } catch {
        /* ignore */
      }
    }
    setView(currentRoundIndex(nt));
  };
  const simResult = (base: Tournament, m: TMatch): TResult => {
    const h = base.teams[m.homeId!]!, a = base.teams[m.awayId!]!;
    let s = quickSim(h, a);
    if (s.homeScore === s.awayScore) s = applyExtraTime(s, h, a);
    return { hs: s.homeScore, as: s.awayScore, pens: s.homeScore === s.awayScore ? penalties(h, a) : null, disallowed: s.events.filter((e) => e.disallowed).length };
  };
  const simMatch = (m: TMatch) => {
    if (!t) return;
    const r = apply(t, m, simResult(t, m), records);
    finishWith(r.t, r.rec);
  };
  const simRound = (allRounds: boolean) => {
    if (!t) return;
    let cur = t, rec = records;
    const ri = currentRoundIndex(t);
    for (let r = ri; r < cur.rounds.length; r++) {
      for (const m of cur.rounds[r]!) {
        const live = cur.rounds[r]!.find((x) => x.id === m.id)!;
        if (!isPlayable(live)) continue;
        const out = apply(cur, live, simResult(cur, live), rec);
        cur = out.t;
        rec = out.rec;
      }
      if (!allRounds) break;
    }
    finishWith(cur, rec);
  };

  const champ = t ? champion(t) : null;

  return (
    <div className="sim-root sim-shell">
      <div aria-hidden="true" className="sim-bg-layer" />
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-2 py-4 sm:py-8">
        <div className="flex items-center justify-between gap-2">
          <Link to="/" className="sim-btn-back sim-text flex h-10 items-center rounded px-3 text-sm">
            ← SINGLE MATCH
          </Link>
          <h1 className="sim-text text-xl sm:text-4xl">🏆 TOURNAMENT</h1>
        </div>

        {!t && (
          <div className="sim-setup flex flex-col gap-3 p-3 sm:p-5">
            <input value={name} onChange={(e) => setName(e.target.value)} className="sim-select sim-text h-11 px-3 text-base" aria-label="Tournament name" />
            <div className="flex items-center justify-between">
              <span className="sim-text text-sm">
                {selected.length}/{MAX_TEAMS} NATIONS
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="sim"
                  onClick={() => setSelected([...all])}
                  className="sim-text text-xs underline opacity-80"
                >
                  SELECT ALL ({all.length})
                </Button>
                <Button variant="sim" onClick={() => setSelected([])} className="sim-text text-xs underline opacity-80">
                  CLEAR
                </Button>
              </div>
            </div>
            <Button variant="sim" onClick={() => setPicking(true)} className="sim-box sim-text h-12 text-base">
              + PICK NATIONS
            </Button>
            <div className="grid grid-cols-4 gap-2">
              {[8, 16, 32, 64, 128, 256, 512, 1024].map((n) => (
                <Button variant="sim" key={n} onClick={() => fillRandom(n)} className="sim-tab-off sim-text h-9 rounded text-xs">
                  RANDOM {n}
                </Button>
              ))}
              {[8, 16, 32, 64, 128, 256, 512, 1024].map((n) => (
                <Button variant="sim" key={`t${n}`} onClick={() => fillTop(n)} className="sim-tab-off sim-text h-9 rounded text-xs">
                  TOP {n}
                </Button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(["ranked", "random"] as const).map((s) => (
                <Button variant="sim" key={s} onClick={() => setSeeding(s)} className={`sim-text h-9 rounded text-xs ${seeding === s ? "sim-box" : "sim-tab-off"}`}>
                  {s === "ranked" ? "SEED BY RANKING" : "RANDOM DRAW"}
                </Button>
              ))}
            </div>
            {selected.length > 0 && (
              <div className="flex max-h-64 flex-wrap gap-1.5 overflow-y-auto">
                {selected.slice(0, 200).map((n) => (
                  <Button variant="sim" key={n.id} onClick={() => toggle(n)} className="sim-tab-off sim-text flex items-center gap-1.5 rounded px-2 py-1 text-[11px]" title="Remove">
                    <Flag src={flagSrc(n)} alt="" className="h-3.5 w-5 " />
                    {n.short} ✕
                  </Button>
                ))}
              </div>
            )}
            {selected.length > 0 && (selected.length & (selected.length - 1)) !== 0 && (
              <p className="sim-text text-xs opacity-70">Not a power of 2 — the top seeds get a bye into round 2.</p>
            )}
            {err && <p className="sim-text sim-error text-sm">{err}</p>}
            <Button variant="sim" disabled={selected.length < 2} onClick={start} className="sim-btn-start sim-text h-14 text-xl disabled:opacity-50">
              START TOURNAMENT
            </Button>
            {history.length > 0 && (
              <div>
                <h2 className="sim-text mb-1 text-xs opacity-80">HALL OF CHAMPIONS</h2>
                {history.map((h, i) => (
                  <div key={i} className="sim-text flex items-center gap-2 py-0.5 text-xs">
                    <Flag src={h.flag} alt="" className="h-4 w-6 " />
                    {h.name.toUpperCase()} <span className="opacity-60">· {h.tournament} ({h.teams} teams)</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {t && (
          <>
            {champ && (
              <div className="sim-panel sim-pop flex flex-col items-center gap-2 p-4 text-center">
                <span className="sim-text sim-gold-text text-sm">{t.name.toUpperCase()} CHAMPIONS</span>
                <Flag src={flagSrc(champ)} alt={`${champ.name} flag`} className="aspect-[3/2] w-40 drop-shadow-lg" />
                <span className="sim-text sim-gold-text text-3xl">🏆 {champ.name.toUpperCase()}</span>
              </div>
            )}
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {t.rounds.map((r, i) => (
                <Button variant="sim" key={i} onClick={() => setView(i)} className={`sim-text h-9 shrink-0 rounded px-3 text-xs ${view === i ? "sim-box" : "sim-tab-off"}`}>
                  {roundName(r.length * 2)}
                </Button>
              ))}
            </div>
            <div className="flex flex-col gap-2 p-2 sm:p-3">
              {(t.rounds[view] ?? []).map((m) => (
                <MatchRow key={m.id} m={m} t={t} onWatch={() => setWatching(m)} onSim={() => simMatch(m)} />
              ))}
            </div>
            {!champ && (
              <div className="grid grid-cols-2 gap-3">
                <Button variant="sim" onClick={() => simRound(false)} className="sim-box sim-text h-12 text-base">
                  SIM ROUND
                </Button>
                <Button variant="sim" onClick={() => simRound(true)} className="sim-btn-start sim-text h-12 text-base">
                  SIM ALL
                </Button>
              </div>
            )}
            <Button
              variant="sim"
              onClick={() => {
                if (champ || confirm("Abandon this tournament?")) persist(null);
              }}
              className="sim-btn-back sim-text h-11 rounded text-sm"
            >
              {champ ? "NEW TOURNAMENT" : "ABANDON TOURNAMENT"}
            </Button>
          </>
        )}
      </div>

      <GlassDock />
      {picking && (
        <NationPicker multi all={all} records={records} title="PICK NATIONS" selectedIds={selected.map((s) => s.id)} max={MAX_TEAMS} onToggle={toggle} onClose={() => setPicking(false)} />
      )}
      {t && watching && watching.homeId && watching.awayId && (
        <LiveMatch
          home={t.teams[watching.homeId]!}
          away={t.teams[watching.awayId]!}
          title={`${t.name.toUpperCase()} · ${roundName(t.rounds.find((r) => r.some((x) => x.id === watching.id))!.length * 2)}`}
          onClose={() => setWatching(null)}
          onDone={(res) => {
            const r = apply(t, watching, res, records);
            setWatching(null);
            finishWith(r.t, r.rec);
          }}
        />
      )}
    </div>
  );
}

function MatchRow({ m, t, onWatch, onSim }: { m: TMatch; t: Tournament; onWatch: () => void; onSim: () => void }) {
  const side = (id: string | null, score?: number) => {
    const n = id ? t.teams[id] : null;
    const won = m.winnerId && id === m.winnerId;
    const lost = m.winnerId !== undefined && id && id !== m.winnerId;
    return (
      <div className={`flex min-w-0 items-center gap-2 ${won ? "sim-winner" : ""} ${lost ? "sim-loser" : ""}`}>
        {n ? <Flag src={flagSrc(n)} alt="" className="h-5 w-7 shrink-0 " /> : <span className="h-5 w-7 shrink-0" />}
        <span className="sim-text min-w-0 flex-1 truncate text-sm" style={won ? { color: "var(--sim-gold)" } : undefined}>
          {n ? n.name.toUpperCase() : m.winnerId !== undefined || isFirstRoundBye(m) ? "BYE" : "TBD"}
        </span>
        {score !== undefined && <span className="sim-text text-base">{score}</span>}
      </div>
    );
  };
  return (
    <div className="sim-panel flex items-center gap-2 p-2">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {side(m.homeId, m.result?.hs)}
        {side(m.awayId, m.result?.as)}
        {m.result?.pens && <span className="sim-text sim-gold-text text-[10px]">PENS {m.result.pens.h} - {m.result.pens.a}</span>}
        {!!m.result?.disallowed && <span className="sim-text sim-disallowed text-[10px]">VAR disallowed {m.result.disallowed} goal{m.result.disallowed > 1 ? "s" : ""}</span>}
      </div>
      {isPlayable(m) && (
        <div className="flex shrink-0 flex-col gap-1">
          <Button variant="sim" onClick={onWatch} className="sim-btn-start sim-text h-8 rounded px-3 text-xs">
            WATCH
          </Button>
          <Button variant="sim" onClick={onSim} className="sim-box sim-text h-8 px-3 text-xs">
            SIM
          </Button>
        </div>
      )}
    </div>
  );
}

const isFirstRoundBye = (m: TMatch) => m.id.startsWith("r0-");
