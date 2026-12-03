import { Button } from "@/components/ui/button";
import { createFileRoute, useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { GlassDock } from "@/components/sim/GlassDock";
import { Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { NATIONS, type Nation } from "@/lib/nations";
import { newMatch, newShootout, quickSim, shootoutStep, startExtraTime, tick, updateRecords, type MatchState, type Records, type ShootoutState } from "@/lib/engine";
import { loadRecords, saveRecords, useCustomNations } from "@/lib/sim-store";
import { MenuDialog } from "@/components/sim/MenuDialog";
import { NationPicker, RecordLines } from "@/components/sim/NationPicker";
import { MatchFeed, ScoreLine, TeamColumn, clockLabel } from "@/components/sim/Scoreboard";
import { DiceButton, NationButton, SpeedSlider, Toggle, delayFromSpeed } from "@/components/sim/Controls";
import { useMatchExtras } from "@/components/sim/useMatchExtras";
import { RivalryDialog } from "@/components/sim/RivalryDialog";
import { balancedOpponent } from "@/lib/match-history";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Matchday Sim — International Football Simulator" },
      { name: "description", content: "Simulate matches between 200+ nations and custom islands, with VAR, penalties, two legs and 64-team tournaments." },
      { property: "og:title", content: "Matchday Sim — International Football Simulator" },
      { property: "og:description", content: "Simulate nations, VAR drama, penalties and 64-team knockout tournaments." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

const randomOther = (all: Nation[], exclude: string) => {
  const pool = all.filter((n) => n.id !== exclude);
  return pool[Math.floor(Math.random() * pool.length)] ?? all[0];
};

type Legs = { leg: 1 | 2; first: { h: number; a: number } | null; pens: { h: number; a: number } | null };

function Home() {
  const { user, rows, reload, all } = useCustomNations();
  const [menu, setMenu] = useState(false);
  const location = useLocation();
  const [picker, setPicker] = useState<"h" | "a" | null>(null);
  const [home, setHome] = useState<Nation>(() => { const n = NATIONS.find((n) => n.id === "ar"); if (!n) throw new Error("Argentina missing"); return n; });
  const [away, setAway] = useState<Nation>(() => { const n = NATIONS.find((n) => n.id === "fr"); if (!n) throw new Error("France missing"); return n; });
  const [match, setMatch] = useState<MatchState | null>(null);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(70);
  const [draws, setDraws] = useState(true);
  const [twoLegs, setTwoLegs] = useState(false);
  const [extraTime, setExtraTime] = useState(true);
  const [legs, setLegs] = useState<Legs>({ leg: 1, first: null, pens: null });
  const [shootout, setShootout] = useState<ShootoutState | null>(null);
  useEffect(() => {
    if (location.hash === "menu") setMenu(true);
    if (location.hash === "search") setPicker("h");
  }, [location.hash]);
  const [records, setRecords] = useState<Records>({});
  const [centre, setCentre] = useState(false);
  const extras = useMatchExtras(match, running);
  useEffect(() => setRecords(loadRecords()), []);

  const delay = delayFromSpeed(speed);
  const live = !!match && (match.phase !== "fulltime" || (!!shootout && !shootout.done));
  // In leg 2 the away nation hosts.
  const mHome = legs.leg === 2 ? away : home;
  const mAway = legs.leg === 2 ? home : away;

  useEffect(() => {
    if (!running || !match || match.phase === "fulltime") return;
    const t = setTimeout(() => setMatch((m) => m && tick(m, mHome, mAway)), delay);
    return () => clearTimeout(t);
  }, [running, match, delay, mHome, mAway]);

  useEffect(() => {
    if (!running || match?.phase !== "fulltime" || !shootout || shootout.done) return;
    const t = setTimeout(() => setShootout((current) => current ? shootoutStep(current, mHome, mAway) : current), Math.max(320, Math.round(delay * 0.75)));
    return () => clearTimeout(t);
  }, [running, match, shootout, delay, mHome, mAway]);

  useEffect(() => {
    if (match?.phase !== "fulltime" || !running) return;
    if (extraTime && !match.aet && match.homeScore === match.awayScore) {
      const knockout = twoLegs ? legs.leg === 2 && (legs.first?.h ?? 0) + match.awayScore === (legs.first?.a ?? 0) + match.homeScore : !draws;
      if (knockout) { setMatch(startExtraTime(match, mHome, mAway)); return; }
    }
    const hGoals = legs.leg === 2 ? match.awayScore : match.homeScore;
    const aGoals = legs.leg === 2 ? match.homeScore : match.awayScore;
    if (twoLegs && legs.leg === 1) {
      setRunning(false);
      setLegs({ leg: 1, first: { h: hGoals, a: aGoals }, pens: null });
      const r = updateRecords(records, mHome, mAway, match.homeScore, match.awayScore);
      setRecords(r);
      saveRecords(r);
      extras.archive(mHome, mAway, match, null);
      return;
    }
    const aggH = hGoals + (twoLegs && legs.first ? legs.first.h : 0);
    const aggA = aGoals + (twoLegs && legs.first ? legs.first.a : 0);
    const needsPens = (!draws || twoLegs) && aggH === aggA;
    if (needsPens && !shootout) {
      setShootout(newShootout());
      return;
    }
    if (needsPens && !shootout?.done) return;
    setRunning(false);
    const matchPens = shootout?.done ? { h: shootout.homeScore, a: shootout.awayScore } : null;
    if (matchPens) {
      const pens = legs.leg === 2 ? { h: matchPens.a, a: matchPens.h } : matchPens;
      setLegs((l) => ({ ...l, pens }));
    }
    // Pens only decide this match's record when the match itself was level.
    const recordPens = match.homeScore === match.awayScore ? matchPens : null;
    const r = updateRecords(records, mHome, mAway, match.homeScore, match.awayScore, recordPens);
    setRecords(r);
    saveRecords(r);
    extras.archive(mHome, mAway, match, recordPens);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match, running, shootout]);

  const start = () => {
    if (live) {
      setRunning((r) => !r);
      return;
    }
    if (twoLegs && legs.leg === 1 && legs.first && match) setLegs({ ...legs, leg: 2 });
    else setLegs({ leg: 1, first: null, pens: null });
    setShootout(null);
    setMatch(newMatch());
    extras.begin();
    setRunning(true);
  };
  const instant = () => {
    const second = !!(twoLegs && legs.leg === 1 && legs.first && match);
    if (second) setLegs({ ...legs, leg: 2 });
    else setLegs({ leg: 1, first: null, pens: null });
    setShootout(null);
    extras.begin();
    setMatch(second ? quickSim(away, home) : quickSim(home, away));
    setRunning(true);
  };
  const reset = () => {
    setMatch(null);
    setShootout(null);
    setRunning(false);
    setLegs({ leg: 1, first: null, pens: null });
  };
  const choose = (side: "h" | "a", n: Nation) => {
    reset();
    if (side === "h") {
      if (n.id === away.id) setAway(home);
      setHome(n);
    } else {
      if (n.id === home.id) setHome(away);
      setAway(n);
    }
  };
  const rematch = (h: Nation, a: Nation) => {
    reset(); setHome(h); setAway(a);
  };
  const randomChoose = (side: "h" | "a", n: Nation) => {
    const next = randomOther(all, n.id);
    if (next) choose(side, next);
  };

  const hs = match ? match.homeScore : 0;
  const as = match ? match.awayScore : 0;
  let note = "";
  if (twoLegs) {
    const myH = legs.leg === 2 ? as : hs;
    const myA = legs.leg === 2 ? hs : as;
    note = legs.leg === 1 ? "1ST LEG" : `AGG ${(legs.first?.h ?? 0) + myH} - ${(legs.first?.a ?? 0) + myA}`;
  }
  if (match?.aet) note += `${note ? " · " : ""}AET`;
  if (legs.pens) note += `${note ? " · " : ""}PENS ${legs.pens.h} - ${legs.pens.a}`;
  const startLabel = live ? (running ? "PAUSE" : "RESUME") : twoLegs && legs.leg === 1 && legs.first && match?.phase === "fulltime" ? "2ND LEG" : match?.phase === "fulltime" ? "REPLAY" : "START";

  const selector = (n: Nation, side: "h" | "a") => (
    <div className={`flex min-w-0 flex-1 items-center gap-1 ${side === "a" ? "flex-row-reverse" : ""}`}>
      <DiceButton disabled={live} onClick={() => randomChoose(side, n)} />
      <NationButton nation={n} disabled={live} label={`Select ${side === "h" ? "home" : "away"} nation`} onClick={() => setPicker(side)} />
    </div>
  );

  return (
    <div className="sim-root sim-shell">
      <div aria-hidden="true" className="sim-bg-layer" />
      <div className="sim-home mx-auto flex w-full max-w-5xl flex-1 flex-col gap-3 px-4 py-4 sm:gap-6 sm:px-8 sm:py-8">
        <header className="sim-page-header"><div><h1>Matchday Sim</h1><p>International football</p></div><span className="sim-status" data-live={running}>{running ? "Live" : match ? "Full time" : "Matchday"}</span></header>
        <div className="flex items-start justify-center gap-x-3 gap-y-2 sm:gap-x-6">
          <Toggle label="Draws" checked={draws} onChange={setDraws} disabled={live} />
          <SpeedSlider value={speed} onChange={setSpeed} />
          <Toggle
            label="Two legs"
            checked={twoLegs}
            onChange={(v) => {
              setTwoLegs(v);
              reset();
            }}
            disabled={live}
          />
        </div>
        <div className="flex gap-3 min-[900px]:gap-24 portrait:flex-col portrait:gap-2">
          {selector(home, "h")}
          {selector(away, "a")}
        </div>
        <div className="sim-scoreboard flex items-start gap-2 px-2 pt-2 sm:gap-8 sm:px-8 sm:pt-6">
          <TeamColumn team={mHome} match={match} side="home" shootout={shootout} />
          <div className={`flex shrink-0 flex-col items-center ${shootout ? "w-40 sm:w-64" : "w-24 sm:w-48"}`}>
            <span className="sim-text h-8 text-2xl sm:h-12 sm:text-5xl">{shootout && !shootout.done ? "PENS" : clockLabel(match)}</span>
            <span key={`${hs}-${as}`} className={`sim-text whitespace-nowrap ${shootout ? "text-3xl sm:text-6xl" : "text-4xl sm:text-7xl"} ${match ? "sim-score" : ""}`} aria-live="polite" aria-label={`Score ${hs} to ${as}${shootout ? `, penalties ${shootout.homeScore} to ${shootout.awayScore}` : ""}`}>
              <ScoreLine homeScore={hs} awayScore={as} shootout={shootout} />
            </span>
            {note && <span className="sim-text mt-1 text-center text-[10px] sm:text-base">{note}</span>}
          </div>
          <TeamColumn team={mAway} match={match} side="away" shootout={shootout} />
        </div>
        {match && <MatchFeed match={match} home={mHome} away={mAway} />}
        <section aria-label="In-app records" className="px-2 sm:px-8">
          <h2 className="sim-text mb-2 text-center text-xs">Match records</h2>
          <div className="grid grid-cols-2 gap-4 sm:gap-8">
            <div className="min-w-0 text-center">
              <RecordLines record={records[mHome.id]} />
            </div>
            <div className="min-w-0 text-center">
              <RecordLines record={records[mAway.id]} />
            </div>
          </div>
        </section>
        <div className="sim-action-bar mt-auto flex items-center gap-3 py-2">
          <Button variant="sim" onClick={start} className="sim-btn-start sim-text flex h-12 flex-1 items-center justify-center gap-2 text-base sm:h-14">
            {running && live ? <Pause size={18} /> : <Play size={18} />}{startLabel === "2ND LEG" ? "Second leg" : startLabel.charAt(0) + startLabel.slice(1).toLowerCase()}
          </Button>
          <Button variant="sim" onClick={extras.toggleSound} className="sim-box flex h-12 w-12 shrink-0 items-center justify-center" aria-label={extras.sound ? "Mute sound" : "Enable sound"} title={extras.sound ? "Mute sound" : "Enable sound"}>
            {extras.sound ? <Volume2 size={20} /> : <VolumeX size={20} />}
          </Button>
          <Button variant="sim" onClick={reset} className="sim-box flex h-12 w-12 shrink-0 items-center justify-center" aria-label="Reset match" title="Reset match"><RotateCcw size={20}/></Button>
        </div>
      </div>
      <GlassDock onMenu={() => setMenu(true)} onSearch={() => setPicker("h")} />
      {picker && (
        <NationPicker
          all={all}
          records={records}
          title={picker === "h" ? "HOME NATION" : "AWAY NATION"}
          selected={(picker === "h" ? home : away).id}
          onClose={() => setPicker(null)}
          onPick={(n) => {
            choose(picker, n);
            setPicker(null);
          }}
        />
      )}
      <MenuDialog open={menu} onClose={() => setMenu(false)} user={user} rows={rows} reload={reload}
        sound={extras.sound} onSound={extras.toggleSound} live={live}
        extraTime={extraTime} onExtraTime={() => setExtraTime((v) => !v)}
        onMatchCentre={() => { setMenu(false); setCentre(true); }}
        onSwap={() => { rematch(away, home); setMenu(false); }}
        onInstant={() => { setMenu(false); instant(); }}
        onSurprise={() => { const h = randomOther(all, ''); if (h) { const a = randomOther(all, h.id); if (a) rematch(h, a); } setMenu(false); }}
        onBalanced={() => { const n = balancedOpponent(all, home, away.id); if (n) choose("a", n); setMenu(false); }} />
      <RivalryDialog open={centre} onClose={() => setCentre(false)} history={extras.history} home={home} away={away} all={all} live={live} onRematch={rematch} />
    </div>
  );
}
