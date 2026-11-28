import { Flag } from "@/components/sim/Flag";
import { Button } from "@/components/ui/button";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { GlassDock } from "@/components/sim/GlassDock";
import { flagSrc, type Nation } from "@/lib/nations";
import { quickSim, strength, updateRecords, type Records } from "@/lib/engine";
import { createLeague, LEAGUE_KEY, MAX_LEAGUE, nextDay, qualifiers, standings, type League } from "@/lib/league";
import { createTournament, MAX_TEAMS, TOURNAMENT_SAVE_KEY } from "@/lib/tournament";
import { loadRecords, saveRecords, useCustomNations } from "@/lib/sim-store";
import { NationPicker } from "@/components/sim/NationPicker";
import { playSound } from "@/lib/sim-audio";

export const Route = createFileRoute("/league")({
  head: () => ({
    meta: [
      { title: "League & Group Stage — Matchday Sim" },
      { name: "description", content: "Run round-robin leagues or World Cup style group stages with live tables, then play the knockouts." },
      { property: "og:title", content: "League & Group Stage — Matchday Sim" },
      { property: "og:description", content: "Round-robin leagues and World Cup groups with live standings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LeaguePage,
});

function LeaguePage() {
  const { all } = useCustomNations();
  const navigate = useNavigate();
  const [mode, setMode] = useState<League["mode"]>("groups");
  const [selected, setSelected] = useState<Nation[]>([]);
  const [picking, setPicking] = useState(false);
  const [double, setDouble] = useState(false);
  const [name, setName] = useState("World Cup");
  const [l, setL] = useState<League | null>(null);
  const [records, setRecords] = useState<Records>({});
  const [err, setErr] = useState("");
  const max = mode === "league" ? MAX_LEAGUE : MAX_TEAMS;

  useEffect(() => {
    setRecords(loadRecords());
    try { const s = localStorage.getItem(LEAGUE_KEY); if (s) setL(JSON.parse(s) as League); } catch { /* ignore */ }
  }, []);
  const persist = (nl: League | null) => {
    setL(nl);
    try { if (nl) localStorage.setItem(LEAGUE_KEY, JSON.stringify(nl)); else localStorage.removeItem(LEAGUE_KEY); } catch { /* ignore */ }
  };
  const fill = (n: number, top: boolean) => {
    const pool = top ? [...all].sort((a, b) => strength(b) - strength(a)) : [...all].sort(() => Math.random() - 0.5);
    setSelected(pool.slice(0, Math.min(n, max)));
  };
  const start = () => {
    try { setErr(""); persist(createLeague(selected, mode, name.trim() || "League", double)); }
    catch (e) { setErr(e instanceof Error ? e.message : "Couldn't start"); }
  };
  const play = (all: boolean) => {
    if (!l) return;
    const nl: League = structuredClone(l);
    let rec = records;
    const day = nextDay(nl);
    for (const g of nl.groups)
      for (const f of g.fixtures) {
        if (f.hs !== undefined || (!all && f.day !== day)) continue;
        const h = nl.teams[f.homeId]!, a = nl.teams[f.awayId]!;
        const s = quickSim(h, a);
        f.hs = s.homeScore; f.as = s.awayScore;
        rec = updateRecords(rec, h, a, f.hs, f.as);
      }
    setRecords(rec); saveRecords(rec); persist(nl); playSound("goal");
  };
  const knockouts = () => {
    if (!l) return;
    const ids = qualifiers(l);
    const t = createTournament(ids.map((id) => l.teams[id]!), "fixed", `${l.name} Knockouts`);
    try { localStorage.setItem(TOURNAMENT_SAVE_KEY, JSON.stringify(t)); } catch { /* ignore */ }
    navigate({ to: "/tournament" });
  };
  const day = l ? nextDay(l) : null;

  return (
    <div className="sim-root sim-shell">
      <div aria-hidden="true" className="sim-bg-layer" />
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-2 py-4 sm:py-8">
        <div className="flex items-center justify-between gap-2">
          <Link to="/" className="sim-btn-back sim-text flex h-10 items-center rounded px-3 text-sm">← SINGLE MATCH</Link>
          <h1 className="sim-text text-xl sm:text-4xl">📊 {l ? l.name.toUpperCase() : "LEAGUE & GROUPS"}</h1>
        </div>

        {!l && (
          <div className="sim-setup flex flex-col gap-3 p-3 sm:p-5">
            <div className="grid grid-cols-2 gap-2">
              {(["groups", "league"] as const).map((m) => (
                <Button variant="sim" key={m} onClick={() => { setMode(m); setName(m === "groups" ? "World Cup" : "League"); }} className={`sim-text h-11 rounded text-sm ${mode === m ? "sim-box" : "sim-tab-off"}`}>
                  {m === "groups" ? "WORLD CUP GROUPS" : "LEAGUE"}
                </Button>
              ))}
            </div>
            <input value={name} onChange={(e) => setName(e.target.value)} className="sim-select sim-text h-11 px-3 text-base" aria-label="Competition name" />
            <span className="sim-text text-sm">{selected.length}/{max} NATIONS {mode === "groups" && selected.length >= 4 ? `· ${Math.ceil(selected.length / 4)} GROUPS` : ""}</span>
            <Button variant="sim" onClick={() => setPicking(true)} className="sim-box sim-text h-12 text-base">+ PICK NATIONS</Button>
            <div className="grid grid-cols-4 gap-2">
              {(mode === "groups" ? [16, 32, 48, 64] : [6, 10, 16, 20]).flatMap((n) => [
                <Button variant="sim" key={`r${n}`} onClick={() => fill(n, false)} className="sim-tab-off sim-text h-9 rounded text-xs">RANDOM {n}</Button>,
              ])}
              {(mode === "groups" ? [16, 32, 48, 64] : [6, 10, 16, 20]).map((n) => (
                <Button variant="sim" key={`t${n}`} onClick={() => fill(n, true)} className="sim-tab-off sim-text h-9 rounded text-xs">TOP {n}</Button>
              ))}
            </div>
            <Button variant="sim" onClick={() => setDouble((d) => !d)} className={`sim-text h-9 rounded text-xs ${double ? "sim-box" : "sim-tab-off"}`}>
              {double ? "✓ " : ""}HOME & AWAY (PLAY EVERYONE TWICE)
            </Button>
            {err && <p className="sim-text text-center text-sm text-destructive">{err}</p>}
            <Button variant="sim" onClick={start} className="sim-btn-start sim-text h-14 text-2xl">KICK OFF</Button>
          </div>
        )}

        {l && (
          <>
            <div className="grid grid-cols-3 gap-2">
              <Button variant="sim" disabled={day === null} onClick={() => play(false)} className="sim-btn-start sim-text h-12 text-sm">{day === null ? "DONE" : `MATCHDAY ${day}`}</Button>
              <Button variant="sim" disabled={day === null} onClick={() => play(true)} className="sim-box sim-text h-12 text-sm">SIM ALL</Button>
              <Button variant="sim" onClick={() => persist(null)} className="sim-btn-back sim-text h-12 text-sm">NEW</Button>
            </div>
            {day === null && l.mode === "groups" && (
              <Button variant="sim" onClick={knockouts} className="sim-btn-gold sim-text h-14 text-lg">🏆 PLAY KNOCKOUTS ({qualifiers(l).length} TEAMS)</Button>
            )}
            {day === null && l.mode === "league" && (() => {
              const c = l.teams[standings(l.groups[0]!.ids, l.groups[0]!.fixtures)[0]!.id]!;
              return (
                <div className="sim-panel sim-reveal flex flex-col items-center gap-2 p-4">
                  <Flag src={flagSrc(c)} alt="" className="h-16 w-24 rounded " />
                  <span className="sim-text text-2xl">🏆 {c.name.toUpperCase()} ARE CHAMPIONS</span>
                </div>
              );
            })()}
            <div className={`grid gap-3 ${l.mode === "groups" ? "sm:grid-cols-2" : ""}`}>
              {l.groups.map((g) => {
                const rows = standings(g.ids, g.fixtures);
                const last = g.fixtures.filter((f) => f.hs !== undefined && f.day === Math.max(0, ...g.fixtures.filter((x) => x.hs !== undefined).map((x) => x.day)));
                return (
                  <div key={g.name} className="sim-panel flex flex-col gap-1 p-2 sm:p-3">
                    <span className="sim-text text-sm">{g.name}</span>
                    <table className="w-full text-xs">
                      <thead><tr className="sim-text opacity-80"><th className="text-left">#</th><th className="text-left">NATION</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GD</th><th>PTS</th></tr></thead>
                      <tbody>
                        {rows.map((r, i) => {
                          const n = l.teams[r.id]!;
                          const q = l.mode === "groups" ? i < 2 : i === 0;
                          return (
                            <tr key={r.id} className={`sim-text ${q ? "" : "opacity-75"}`}>
                              <td>{i + 1}</td>
                              <td className="flex items-center gap-1 py-0.5"><Flag src={flagSrc(n)} alt="" className="h-3.5 w-5 shrink-0 rounded-sm " /><span className="truncate">{n.short}</span>{q && <span className="sim-record-win">●</span>}</td>
                              <td className="text-center">{r.p}</td><td className="text-center">{r.w}</td><td className="text-center">{r.d}</td><td className="text-center">{r.l}</td>
                              <td className="text-center">{r.gf - r.ga > 0 ? "+" : ""}{r.gf - r.ga}</td><td className="text-center">{r.pts}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {last.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-x-3 text-[10px] sim-text opacity-80">
                        {last.map((f) => <span key={`${f.homeId}-${f.awayId}-${f.day}`}>{l.teams[f.homeId]!.short} {f.hs}-{f.as} {l.teams[f.awayId]!.short}</span>)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
      <GlassDock />
      {picking && (
        <NationPicker all={all} records={records} title="PICK NATIONS" multi selectedIds={selected.map((s) => s.id)} max={max} onClose={() => setPicking(false)}
          onToggle={(n) => setSelected((s) => (s.some((x) => x.id === n.id) ? s.filter((x) => x.id !== n.id) : s.length >= max ? s : [...s, n]))} />
      )}
    </div>
  );
}
