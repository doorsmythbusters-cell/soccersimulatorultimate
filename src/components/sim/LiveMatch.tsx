import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import type { Nation } from "@/lib/nations";
import { applyExtraTime, newMatch, penalties, quickSim, tick, type MatchState } from "@/lib/engine";
import type { TResult } from "@/lib/tournament";
import { MatchFeed, TeamColumn, clockLabel } from "./Scoreboard";
import { SpeedSlider, delayFromSpeed } from "./Controls";
import { useMatchExtras } from "./useMatchExtras";

/** Full-screen live knockout match used by tournament mode. */
export function LiveMatch({ home, away, title, onDone, onClose }: { home: Nation; away: Nation; title: string; onDone: (r: TResult) => void; onClose: () => void }) {
  const [match, setMatch] = useState<MatchState>(() => newMatch());
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState(70);
  const [pens, setPens] = useState<{ h: number; a: number } | null>(null);
  const done = match.phase === "fulltime";
  const extras = useMatchExtras(match, running);
  useEffect(() => { extras.begin(); }, []);

  useEffect(() => {
    if (!running || done) return;
    const t = setTimeout(() => setMatch((m) => tick(m, home, away)), delayFromSpeed(speed));
    return () => clearTimeout(t);
  }, [running, done, match, speed, home, away]);

  useEffect(() => {
    if (!done || match.homeScore !== match.awayScore || pens) return;
    if (!match.aet) setMatch(applyExtraTime(match, home, away));
    else setPens(penalties(home, away));
  }, [done, match, pens, home, away]);

  const finish = () => {
    const matchPens = match.homeScore === match.awayScore ? pens : null;
    extras.archive(home, away, match, matchPens);
    onDone({ hs: match.homeScore, as: match.awayScore, pens: matchPens, disallowed: match.events.filter((e) => e.disallowed).length });
  };

  const skip = () => {
    const m = quickSim(home, away);
    // keep events from the live part feel: just jump to the simulated end
    setMatch(m);
  };

  const winner = done && (match.homeScore !== match.awayScore || pens) ? (match.homeScore > match.awayScore || (match.homeScore === match.awayScore && pens && pens.h > pens.a) ? home : away) : null;

  return (
    <div className="sim-overlay fixed inset-0 z-50 overflow-y-auto p-2">
      <div className="sim-panel sim-root mx-auto flex max-w-3xl flex-col gap-4 p-3 sm:p-6">
        <div className="flex items-center justify-between">
          <span className="sim-text text-lg sm:text-2xl">{title}</span>
          {!done && (
            <Button variant="sim" onClick={onClose} className="sim-box sim-text h-9 px-3 text-sm" aria-label="Close match">
              ✕
            </Button>
          )}
        </div>
        <div className="flex justify-center">
          <SpeedSlider value={speed} onChange={setSpeed} />
        </div>
        <div className="flex items-start gap-2">
          <TeamColumn team={home} match={match} side="home" />
          <div className="flex w-24 shrink-0 flex-col items-center sm:w-40">
            <span className="sim-text h-8 text-2xl sm:text-4xl">{clockLabel(match)}</span>
            <span key={`${match.homeScore}-${match.awayScore}`} className="sim-score sim-text whitespace-nowrap text-4xl sm:text-6xl" aria-live="polite">
              {match.homeScore} - {match.awayScore}
            </span>
            {pens && <span className="sim-text sim-gold-text mt-1 text-xs sm:text-base">PENS {pens.h} - {pens.a}</span>}
          </div>
          <TeamColumn team={away} match={match} side="away" />
        </div>
        {winner && <p className="sim-text sim-gold-text sim-pop text-center text-xl">{winner.name.toUpperCase()} GO THROUGH!</p>}
        <MatchFeed match={match} home={home} away={away} />
        <div className="grid grid-cols-2 gap-3">
          {done ? (
            <Button variant="sim" onClick={finish} disabled={!winner} className="sim-btn-start sim-text col-span-2 h-12 text-lg">
              CONTINUE
            </Button>
          ) : (
            <>
              <Button variant="sim" onClick={() => setRunning((r) => !r)} className="sim-btn-start sim-text h-12 text-lg">
                {running ? "PAUSE" : "RESUME"}
              </Button>
              <Button variant="sim" onClick={skip} className="sim-box sim-text h-12 text-lg">
                SKIP TO FT
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
