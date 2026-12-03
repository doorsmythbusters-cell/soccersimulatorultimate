import { Flag } from "@/components/sim/Flag";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { Check, X } from "lucide-react";
import { flagSrc, type Nation } from "@/lib/nations";
import { minuteLabel, type MatchState, type ShootoutState } from "@/lib/engine";

/** Goal minutes; VAR-disallowed goals show in red and struck through. */
export function GoalTimes({ match, team }: { match: MatchState; team: Nation }) {
  const goals = match.events.filter((e) => e.type === "goal" && e.teamId === team.id).reverse();
  if (!goals.length) return <>—</>;
  return (
    <>
      {goals.map((g, i) => (
        <span key={i}>
          {i > 0 && ", "}
          <span className={g.disallowed ? "sim-disallowed line-through" : g.varTicks !== undefined ? "sim-flash" : ""} title={g.disallowed ? "Disallowed by VAR" : undefined}>
            {minuteLabel(g)}
          </span>
        </span>
      ))}
    </>
  );
}

export function PenaltyCircles({ shootout, side, teamName }: { shootout: ShootoutState; side: "home" | "away"; teamName: string }) {
  const kicks = shootout.kicks.filter((kick) => kick.side === side);
  return (
    <span className="flex min-h-6 flex-wrap items-center justify-center gap-1.5" aria-label={`${teamName} penalties: ${side === "home" ? shootout.homeScore : shootout.awayScore} scored`}>
      {Array.from({ length: Math.max(5, kicks.length) }, (_, index) => {
        const kick = kicks[index];
        return (
          <span
            key={index}
            className="sim-penalty-circle"
            data-result={kick ? (kick.scored ? "scored" : "missed") : "pending"}
            title={kick ? (kick.scored ? `Penalty ${index + 1}: scored` : `Penalty ${index + 1}: missed`) : `Penalty ${index + 1}: waiting`}
          >
            {kick ? (kick.scored ? <Check aria-hidden="true" /> : <X aria-hidden="true" />) : null}
          </span>
        );
      })}
    </span>
  );
}

export function ScoreLine({ homeScore, awayScore, shootout }: { homeScore: number; awayScore: number; shootout?: ShootoutState | null }) {
  return (
    <>
      {homeScore}
      {shootout && <span className="sim-shootout-score"> ({shootout.homeScore})</span>}
      <span className="sim-score-divider"> – </span>
      {awayScore}
      {shootout && <span className="sim-shootout-score"> ({shootout.awayScore})</span>}
    </>
  );
}

export function TeamColumn({ team, match, side, shootout }: { team: Nation; match: MatchState | null; side: "home" | "away"; shootout?: ShootoutState | null }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
      <Flag key={team.id} src={flagSrc(team)} alt={`${team.name} flag`} className="sim-team-flag aspect-[3/2] rounded-xl w-full max-w-[230px] " />
      <span className="sim-text w-full min-w-0 text-center text-base leading-tight [overflow-wrap:anywhere] sm:text-3xl">
        {team.name}
      </span>
      {match && (
        <span aria-label={shootout ? `${team.name} shootout` : `${team.name} goal times`} className="sim-text w-full text-center text-xs leading-relaxed [overflow-wrap:anywhere] sm:text-base">
          {shootout ? <PenaltyCircles shootout={shootout} side={side} teamName={team.name} /> : <GoalTimes match={match} team={team} />}
        </span>
      )}
      <span className="sr-only">{side}</span>
    </div>
  );
}

export function clockLabel(m: MatchState | null) {
  if (!m) return "";
  if (m.phase === "fulltime") return "FT";
  if (m.phase === "halftime") return "HT";
  if (m.phase === "extraHalftime") return "ET HT";
  return m.extra > 0 ? `${m.phase === "first" ? 45 : 90}+${m.extra}'` : `${m.minute}'`;
}

/** One- or two-word commentary for the feed. */
function shortLabel(e: { type: string; text: string; disallowed?: boolean }): string {
  if (e.disallowed) return "NO GOAL";
  switch (e.type) {
    case "kickoff":
      if (e.text.startsWith("Extra")) return "EXTRA TIME";
      if (e.text.startsWith("The second period")) return "ET 2ND HALF";
      return e.text.startsWith("Back") ? "2ND HALF" : "KICK OFF";
    case "goal":
      return "GOAL!";
    case "var":
      return "VAR";
    case "save":
      return "SAVE";
    case "chance":
      return "MISS";
    case "corner":
      return "CORNER";
    case "offside":
      return "OFFSIDE";
    case "red":
      return "RED CARD";
    case "yellow":
      return "YELLOW";
    case "foul":
      return /signals/.test(e.text) ? "STOPPAGE" : "FOUL";
    case "halftime":
      return "HALF TIME";
    case "fulltime":
      return "FULL TIME";
    default:
      return "";
  }
}

/** How many commentary lines to keep on screen — newest first, so the controls below never need scrolling. */
const FEED_ROWS = 3;

/** Commentary + stats panel (new feature). */
export function MatchFeed({ match, home, away }: { match: MatchState; home: Nation; away: Nation }) {
  const [tab, setTab] = useState<"feed" | "stats">("feed");
  const rows: [string, number | string, number | string][] = [
    ["Possession", `${Math.round(match.home.possession)}%`, `${Math.round(match.away.possession)}%`],
    ["Shots", match.home.shots, match.away.shots],
    ["On target", match.home.shotsOnTarget, match.away.shotsOnTarget],
    ["Corners", match.home.corners, match.away.corners],
    ["Fouls", match.home.fouls, match.away.fouls],
    ["Yellow cards", match.home.yellows, match.away.yellows],
    ["Red cards", match.home.reds, match.away.reds],
    ["Offsides", match.home.offsides, match.away.offsides],
    ["Passes", match.home.passes, match.away.passes],
  ];
  const varCount = match.events.filter((e) => e.disallowed).length;
  return (
    <section className="sim-match-details sim-panel-soft mx-2 p-2 sm:mx-8 sm:p-3">
      <div className="mb-1.5 grid grid-cols-2 gap-2">
        {(["feed", "stats"] as const).map((t) => (
          <Button variant="sim" key={t} onClick={() => setTab(t)} className={`sim-text h-8 rounded text-xs ${tab === t ? "sim-box" : "sim-tab-off"}`}>
            {t === "feed" ? "Commentary" : "Statistics"}
          </Button>
        ))}
      </div>
      {tab === "feed" ? (
        <ul aria-live="polite" className="flex flex-col gap-1 text-xs">
          {match.events
            .map((e, i) => ({ e, i }))
            .slice(0, FEED_ROWS)
            .map(({ e, i }) => (
              <li
                key={`${e.type}-${e.minute}-${e.extra ?? 0}-${e.teamId ?? "match"}-${e.disallowed ?? false}`}
                className={`sim-feed-event sim-text font-semibold ${e.type === "goal" ? (e.disallowed ? "sim-disallowed" : "sim-gold-text") : e.type === "var" ? "sim-disallowed" : "opacity-85"}`}
              >
                <span className="mr-2 inline-block w-10 opacity-70">{minuteLabel(e)}</span>
                {e.type === "yellow" ? "🟨 " : e.type === "red" ? "🟥 " : e.type === "goal" ? (e.disallowed ? "📺 " : "⚽ ") : e.type === "var" ? "📺 " : ""}
                {shortLabel(e)}
              </li>
            ))}
        </ul>
      ) : (
        <table className="w-full text-xs">
          <thead>
            <tr className="sim-text">
              <th className="text-left">{home.short}</th>
              <th />
              <th className="text-right">{away.short}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([k, a, b]) => (
              <tr key={k} className="sim-text">
                <td className="py-0.5 text-left">{a}</td>
                <td className="text-center font-semibold opacity-70">{k}</td>
                <td className="text-right">{b}</td>
              </tr>
            ))}
            <tr className="sim-text">
              <td />
              <td className="sim-disallowed text-center">VAR disallowed: {varCount}</td>
              <td />
            </tr>
          </tbody>
        </table>
      )}
    </section>
  );
}
