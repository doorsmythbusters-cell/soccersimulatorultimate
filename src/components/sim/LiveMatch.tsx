import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import type { Nation } from "@/lib/nations";
import { newMatch, newShootout, quickSim, shootoutStep, startExtraTime, tick, type MatchState, type ShootoutState } from "@/lib/engine";
import type { TResult } from "@/lib/tournament";
import { MatchFeed, ScoreLine, TeamColumn, clockLabel } from "./Scoreboard";
import { SpeedSlider, delayFromSpeed } from "./Controls";
import { useMatchExtras } from "./useMatchExtras";

/** Full-screen live knockout match used by tournament mode. */
export function LiveMatch({ home, away, title, onDone, onClose }: { home: Nation; away: Nation; title: string; onDone: (r: TResult) => void; onClose: () => void }) {
  const [match, setMatch] = useState<MatchState>(() => newMatch());
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState(70);
  const [shootout, setShootout] = useState<ShootoutState | null>(null);
  const done = match.phase === "fulltime";
  const finished = done && (match.homeScore !== match.awayScore || shootout?.done === true);
  const extras = useMatchExtras(match, running);
  useEffect(() => { extras.begin(); }, []);

  useEffect(() => {
    if (!running || done) return;
    const t = setTimeout(() => setMatch((m) => tick(m, home, away)), delayFromSpeed(speed));
    return () => clearTimeout(t);
  }, [running, done, match, speed, home, away]);

  useEffect(() => {
    if (!done || match.homeScore !== match.awayScore) return;
    if (!match.aet) setMatch(startExtraTime(match, home, away));
    else if (!shootout) setShootout(newShootout());
  }, [done, match, shootout, home, away]);

  useEffect(() => {
    if (!running || !done || !shootout || shootout.done) return;
    const t = setTimeout(() => setShootout((current) => current ? shootoutStep(current, home, away) : current), Math.max(320, Math.round(delayFromSpeed(speed) * 0.75)));
    return () => clearTimeout(t);
  }, [running, done, shootout, speed, home, away]);

  useEffect(() => {
    if (finished) setRunning(false);
  }, [finished]);

  const finish = () => {
    const matchPens = match.homeScore === match.awayScore && shootout?.done ? { h: shootout.homeScore, a: shootout.awayScore } : null;
    extras.archive(home, away, match, matchPens);
    onDone({ hs: match.homeScore, as: match.awayScore, pens: matchPens, disallowed: match.events.filter((e) => e.disallowed).length });
  };

  const skip = () => {
    if (shootout && !shootout.done) {
      let result = shootout;
      while (!result.done) result = shootoutStep(result, home, away);
      setShootout(result);
      return;
    }
    setShootout(null);
    if (match.phase === "extraFirst" || match.phase === "extraHalftime" || match.phase === "extraSecond") {
      let result = match;
      while (result.phase !== "fulltime") result = tick(result, home, away);
      setMatch(result);
    } else {
      setMatch(quickSim(home, away));
    }
    setRunning(true);
  };

  const winner = finished
    ? match.homeScore > match.awayScore || (match.homeScore === match.awayScore && shootout?.winner === "home")
      ? home
      : away
    : null;

  return (
    <div className="sim-overlay fixed inset-0 z-50 overflow-y-auto p-2">
      <div className="sim-panel sim-root mx-auto flex max-w-3xl flex-col gap-4 p-3 sm:p-6">
        <div className="flex items-center justify-between">
          <span className="sim-text text-lg sm:text-2xl">{title}</span>
          {!finished && (
            <Button variant="sim" onClick={onClose} className="sim-box sim-text h-9 px-3 text-sm" aria-label="Close match">
              ✕
            </Button>
          )}
        </div>
        <div className="flex justify-center">
          <SpeedSlider value={speed} onChange={setSpeed} />
        </div>
        <div className="flex items-start gap-2">
          <TeamColumn team={home} match={match} side="home" shootout={shootout} />
          <div className="flex w-28 shrink-0 flex-col items-center sm:w-44">
            <span className="sim-text h-8 text-2xl sm:text-4xl">{shootout && !shootout.done ? "PENS" : clockLabel(match)}</span>
            <span key={`${match.homeScore}-${match.awayScore}`} className="sim-score sim-text whitespace-nowrap text-3xl sm:text-5xl" aria-live="polite">
              <ScoreLine homeScore={match.homeScore} awayScore={match.awayScore} shootout={shootout} />
            </span>
            {shootout && <span className="sim-text mt-1 text-center text-[10px] opacity-60 sm:text-xs">PENALTY SHOOTOUT</span>}
          </div>
          <TeamColumn team={away} match={match} side="away" shootout={shootout} />
        </div>
        {winner && <p className="sim-text sim-gold-text sim-pop text-center text-xl">{winner.name.toUpperCase()} GO THROUGH!</p>}
        <MatchFeed match={match} home={home} away={away} />
        <div className="grid grid-cols-2 gap-3">
          {finished ? (
            <Button variant="sim" onClick={finish} className="sim-btn-start sim-text col-span-2 h-12 text-lg">
              CONTINUE
            </Button>
          ) : (
            <>
              <Button variant="sim" onClick={() => setRunning((r) => !r)} className="sim-btn-start sim-text h-12 text-lg">
                {running ? "PAUSE" : "RESUME"}
              </Button>
              <Button variant="sim" onClick={skip} className="sim-box sim-text h-12 text-lg">
                {shootout ? "SKIP SHOOTOUT" : "SKIP TO FT"}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
