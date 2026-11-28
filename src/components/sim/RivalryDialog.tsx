import { Flag } from "@/components/sim/Flag";
import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Download, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { flagSrc, type Nation } from "@/lib/nations";
import { rivalry, winner, type SavedMatch } from "@/lib/match-history";

export function RivalryDialog({ open, onClose, history, home, away, all, onRematch, live }: {
  open: boolean; onClose: () => void; history: SavedMatch[]; home: Nation; away: Nation;
  all: Nation[]; onRematch: (home: Nation, away: Nation) => void; live: boolean;
}) {
  const [tab, setTab] = useState<"rivalry" | "history">("rivalry");
  const r = rivalry(history, home.id, away.id);
  const results = tab === "rivalry" ? r.matches : history;
  const exportResults = () => {
    const blob = new Blob([JSON.stringify(results, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a"); link.href = url; link.download = "matchday-results.json"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <Dialog.Root open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="sim-overlay fixed inset-0 z-50" />
      <Dialog.Content aria-describedby={undefined} className="sim-root sim-panel fixed left-1/2 top-1/2 z-50 flex max-h-[90dvh] w-[calc(100%-24px)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <Dialog.Title className="sim-text text-xl">MATCH CENTRE</Dialog.Title>
          <div className="flex gap-2">
            <Button variant="sim" disabled={!results.length} onClick={exportResults} aria-label="Download results" title="Download results" className="sim-box h-9 w-9"><Download size={18}/></Button>
            <Dialog.Close asChild><Button variant="sim" aria-label="Close match centre" title="Close" className="sim-box h-9 w-9"><X size={18}/></Button></Dialog.Close>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(["rivalry", "history"] as const).map((t) => <Button variant="sim" key={t} aria-pressed={tab === t} onClick={() => setTab(t)} className={`sim-text h-10 ${tab === t ? "sim-box" : "sim-tab-off"}`}>{t === "rivalry" ? "HEAD TO HEAD" : "ALL MATCHES"}</Button>)}
        </div>
        {tab === "rivalry" && <section aria-label="Head to head" className="py-2">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center">
            <div className="min-w-0"><Flag src={flagSrc(home)} alt="" className="mx-auto mb-2 h-12 w-16 "/><p className="sim-text text-xs [overflow-wrap:anywhere]">{home.name}</p><p className="sim-gold-text text-3xl font-extrabold">{r.homeWins}</p></div>
            <div className="sim-text text-xs"><p>{r.matches.length} MATCHES</p><p className="mt-2 opacity-70">{r.draws} DRAWS</p></div>
            <div className="min-w-0"><Flag src={flagSrc(away)} alt="" className="mx-auto mb-2 h-12 w-16 "/><p className="sim-text text-xs [overflow-wrap:anywhere]">{away.name}</p><p className="sim-gold-text text-3xl font-extrabold">{r.awayWins}</p></div>
          </div>
          <p className="sim-text mt-2 text-center text-xs">GOALS {r.homeGoals} – {r.awayGoals}</p>
          {r.streak > 0 && <p className="sim-gold-text mt-2 text-center text-xs font-bold">🔥 {r.leader === home.id ? home.name : away.name} · {r.streak} WIN STREAK</p>}
          <div className="mt-2 flex justify-center gap-1" aria-label="Recent form">
            {r.matches.slice(0, 5).reverse().map((m) => <span key={m.id} title={`${m.home.name} ${m.hs}–${m.as} ${m.away.name}`} className={`sim-form ${winner(m) === home.id ? "sim-form-win" : winner(m) === away.id ? "sim-form-loss" : "sim-tab-off"}`}>{winner(m) === home.id ? "W" : winner(m) === away.id ? "L" : "D"}</span>)}
          </div>
        </section>}
        <div className="min-h-0 overflow-y-auto">
          {!results.length ? <p className="sim-text py-6 text-center text-sm opacity-70">No matches yet</p> : results.map((m) => {
            const h = all.find((n) => n.id === m.home.id), a = all.find((n) => n.id === m.away.id);
            return <article key={m.id} className="sim-history-row flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="sim-text text-xs opacity-60">{new Date(m.at).toLocaleDateString()} {m.pens ? `· PENS ${m.pens.h}–${m.pens.a}` : ""}</p>
                <p className="sim-text mt-1 text-sm [overflow-wrap:anywhere]">{m.home.name} <span className="sim-gold-text">{m.hs}–{m.as}</span> {m.away.name}</p>
                {m.disallowed > 0 && <p className="sim-disallowed mt-1 text-xs">VAR: {m.disallowed} disallowed</p>}
              </div>
              <Button variant="sim" disabled={live || !h || !a} onClick={() => { if (h && a) { onRematch(h, a); onClose(); } }} className="sim-box h-10 w-10 shrink-0" aria-label={`Rematch ${m.home.name} versus ${m.away.name}`} title="Rematch"><RotateCcw size={18}/></Button>
            </article>;
          })}
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}