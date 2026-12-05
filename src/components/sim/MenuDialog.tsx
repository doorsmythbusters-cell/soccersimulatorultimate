import { Flag } from "@/components/sim/Flag";
import { Button } from "@/components/ui/button";
import { useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { addCustomNation, refreshCustomNationFlag, deleteContinentNations } from "@/lib/nations.functions";
import type { CustomRow } from "@/lib/sim-store";
import { ArrowLeftRight, Scale, History, Zap, Shuffle, Timer, Trophy, Volume2, VolumeX, Music2, RefreshCw } from "lucide-react";
import { playSound, unlockAudio } from "@/lib/sim-audio";
import { SubdivisionImport } from "./SubdivisionImport";
import { NATIONS } from "@/lib/nations";
import { uniqueImportNames } from "@/lib/subdivisions";

export function MenuDialog({
  open,
  onClose,
  user,
  rows,
  reload,
  sound, onSound, live, onMatchCentre, onSwap, onBalanced, onInstant, onSurprise, extraTime, onExtraTime,
}: {
  open: boolean;
  onClose: () => void;
  user: User | null;
  rows: CustomRow[];
  reload: () => void;
  sound: boolean; onSound: () => void; live: boolean;
  onMatchCentre: () => void; onSwap: () => void; onBalanced: () => void; onInstant: () => void; onSurprise: () => void; extraTime: boolean; onExtraTime: () => void;
}) {
  const [tab, setTab] = useState<"account" | "nations">("account");
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [name, setName] = useState("");
  const [flagUrl, setFlagUrl] = useState("");
  const stopImport = useRef(false);
  const importing = useRef(false);
  const add = useServerFn(addCustomNation);
  const refreshFlag = useServerFn(refreshCustomNationFlag);
  const removeContinent = useServerFn(deleteContinentNations);
  if (!open) return null;

  const auth = async () => {
    setBusy(true);
    setMsg("");
    const r =
      mode === "in"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
    setBusy(false);
    if (r.error) setMsg(r.error.message);
    else if (mode === "up" && !r.data.session) setMsg("Check your email to confirm your account.");
  };
  const google = async () => {
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (r.error) setMsg(String(r.error.message ?? r.error));
  };
  const addNation = async (requestedNames?: readonly string[]) => {
    if (importing.current) return;
    const names = uniqueImportNames(requestedNames ?? name.split(","));
    if (!names.length) return;
    const flags = requestedNames ? [] : flagUrl.split(",").map((s) => s.trim());
    importing.current = true;
    stopImport.current = false;
    setBusy(true);
    setMsg("");
    let completed = 0;
    for (let i = 0; i < names.length; i++) {
      if (stopImport.current) break;
      setProgress(`${i + 1}/${names.length}: ${names[i]}`);
      try {
        const nationName = names[i];
        if (!nationName) continue;
        const ownFlag = flags[i];
        await add({ data: { name: nationName, ...(ownFlag ? { flagUrl: ownFlag } : {}) } });
        reload();
        completed++;
      } catch (e) {
        setMsg(`${names[i]} — ${e instanceof Error ? e.message : "Failed"}. Import paused; remaining names are kept below.`);
        break;
      }
    }
    setProgress("");
    setBusy(false);
    importing.current = false;
    setName(names.slice(completed).join(", "));
    setFlagUrl(flags.slice(completed).join(", "));
    if (completed === names.length) setMsg(`Added ${completed} nation${completed === 1 ? "" : "s"}.`);
    else if (stopImport.current) setMsg(`Stopped after ${completed} additions. ${names.length - completed} names remain below.`);
  };
  const refreshFlags = async () => {
    if (importing.current || !rows.length) return;
    importing.current = true;
    stopImport.current = false;
    setBusy(true);
    setMsg("");
    let changed = 0;
    let failed = 0;
    let processed = 0;
    // Fix the obviously wrong ones first: subdivisions showing a whole-country flag, and stand-ins.
    const suspect = (r: { name: string; flag_url: string }) =>
      r.flag_url.startsWith("data:") || (/\(.+\)$/.test(r.name) && /flagcdn\.com\/w320\/[a-z]{2}\.png$/.test(r.flag_url));
    const list = [...rows].sort((a, b) => Number(suspect(b)) - Number(suspect(a)));
    const BATCH = 6;
    for (let i = 0; i < list.length; i += BATCH) {
      if (stopImport.current) break;
      setProgress(`Refreshing ${Math.min(i + BATCH, list.length)}/${list.length}`);
      const results = await Promise.allSettled(list.slice(i, i + BATCH).map((row) => refreshFlag({ data: { id: row.id } })));
      let batchChanged = false;
      for (const r of results) {
        processed++;
        if (r.status === "rejected") failed++;
        else if (r.value.changed) { changed++; batchChanged = true; }
      }
      if (batchChanged) reload();
    }
    setProgress("");
    setBusy(false);
    importing.current = false;
    reload();
    setMsg(`${stopImport.current ? "Stopped. " : ""}Updated ${changed} flag${changed === 1 ? "" : "s"}; ${processed - changed - failed} unchanged${failed ? `; ${failed} failed` : ""}.`);
  };
  const removeContinentNations = async () => {
    if (importing.current || !window.confirm("Remove every nation added from a continent import? Your own typed nations stay.")) return;
    setBusy(true);
    setMsg("");
    try {
      const r = await removeContinent();
      setMsg(`Removed ${r.deleted} continent nation${r.deleted === 1 ? "" : "s"}.`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Couldn't remove them.");
    }
    setBusy(false);
    reload();
  };
  const del = async (id: string) => {
    await supabase.from("custom_nations").delete().eq("id", id);
    reload();
  };
  const input = "sim-select sim-text h-11 w-full px-3 text-base placeholder:opacity-60";

  return (
    <div className="sim-overlay fixed inset-0 z-50 flex items-center justify-center p-3" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Menu" className="sim-menu-sheet sim-panel sim-root flex max-h-[92dvh] w-full max-w-md flex-col gap-3 overflow-y-auto p-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <span className="sim-text text-2xl">Menu</span>
          <Button variant="sim" onClick={onClose} className="sim-box sim-text h-9 w-9 text-lg" aria-label="Close">
            ✕
          </Button>
        </div>
        <Link to="/tournament" onClick={() => { unlockAudio(); playSound("click"); onClose(); }} className="sim-btn-gold flex h-11 items-center justify-center text-base">
          🏆 Tournament
        </Link>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="sim" onClick={onMatchCentre} className="sim-box sim-text flex h-11 items-center justify-center gap-2 text-xs"><History size={16} /> Match centre</Button>
          <Button variant="sim" onClick={onSound} aria-pressed={sound} className="sim-tab-off sim-text flex h-11 items-center justify-center gap-2 text-xs">{sound ? <Volume2 size={16}/> : <VolumeX size={16}/>} Sound {sound ? "ON" : "OFF"}</Button>
          <Button variant="sim" disabled={live} onClick={onSwap} className="sim-tab-off sim-text flex h-11 items-center justify-center gap-2 text-xs"><ArrowLeftRight size={16}/> Swap sides</Button>
          <Button variant="sim" disabled={live} onClick={onBalanced} className="sim-tab-off sim-text flex h-11 items-center justify-center gap-2 text-xs"><Scale size={16}/> Balanced rival</Button>
          <Button variant="sim" disabled={live} onClick={onInstant} className="sim-tab-off sim-text flex h-11 items-center justify-center gap-2 text-xs"><Zap size={16}/> Instant result</Button>
          <Button variant="sim" disabled={live} onClick={onSurprise} className="sim-tab-off sim-text flex h-11 items-center justify-center gap-2 text-xs"><Shuffle size={16}/> Surprise match</Button>
          <Button variant="sim" disabled={live} onClick={onExtraTime} className="sim-tab-off sim-text flex h-11 items-center justify-center gap-2 text-xs"><Timer size={16}/> Extra time: {extraTime ? "ON" : "OFF"}</Button>
          <Link to="/league" onClick={() => { unlockAudio(); playSound("click"); onClose(); }} className="sim-tab-off sim-text flex h-11 items-center justify-center gap-2 rounded text-xs"><Trophy size={16}/> League & groups</Link>
        </div>
        <Button variant="sim" disabled={!sound} onClick={() => { unlockAudio(); playSound("goal"); }} className="sim-tab-off sim-text flex h-10 shrink-0 items-center justify-center gap-2 text-xs"><Music2 size={16} /> Preview goal sound</Button>
        <div className="grid grid-cols-2 gap-2">
          {(["account", "nations"] as const).map((t) => (
            <Button variant="sim"
              key={t}
              onClick={() => {
                setTab(t);
                setMsg("");
              }}
              className={`sim-text h-10 rounded ${tab === t ? "sim-box" : "sim-tab-off"}`}
            >
              {t === "account" ? "Account" : "My nations"}
            </Button>
          ))}
        </div>

        {tab === "account" &&
          (user ? (
            <div className="flex flex-col gap-3">
              <p className="sim-text text-sm">Signed in as {user.email}</p>
              <p className="sim-text text-xs opacity-70">
                {rows.length} custom nation{rows.length === 1 ? "" : "s"}
              </p>
              <Button variant="sim" onClick={() => supabase.auth.signOut()} className="sim-btn-back sim-text h-11 rounded">
                Sign out
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <input className={input} placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <input className={input} placeholder="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <Button variant="sim" disabled={busy} onClick={auth} className="sim-btn-start sim-text h-11">
                {mode === "in" ? "Sign in" : "Create account"}
              </Button>
              <Button variant="sim" onClick={google} className="sim-btn-back sim-text h-11 rounded">
                Continue with Google
              </Button>
              <Button variant="sim" onClick={() => setMode(mode === "in" ? "up" : "in")} className="sim-text text-sm underline">
                {mode === "in" ? "No account? Create one" : "Have an account? Sign in"}
              </Button>
            </div>
          ))}

        {tab === "nations" &&
          (user ? (
            <div className="flex flex-col gap-3">
              <SubdivisionImport existing={[...NATIONS.map((nation) => nation.name), ...rows.map((row) => row.name)]} busy={busy} onImport={(names) => { void addNation(names); }} onStop={() => { stopImport.current = true; }} />
              <div className="flex items-center justify-between gap-3">
                <p className="sim-text text-xs opacity-80">My nations</p>
                <Button variant="sim" disabled={busy || !rows.length} onClick={() => { void refreshFlags(); }} className="sim-box sim-text flex h-9 items-center gap-2 px-3 text-xs">
                  <RefreshCw size={14} className={busy ? "animate-spin" : ""} /> Refresh saved flags
                </Button>
              </div>
              <div className="flex gap-2">
                <Button variant="sim" disabled={busy || !rows.length} onClick={() => { void removeContinentNations(); }} className="sim-btn-back sim-text h-9 flex-1 text-xs">Remove continent nations</Button>
                {busy && <Button variant="sim" onClick={() => { stopImport.current = true; }} className="sim-box sim-text h-9 px-3 text-xs">Stop</Button>}
              </div>
              <textarea
                aria-label="Nation names"
                disabled={busy}
                className={input}
                placeholder="e.g. Little Saint James, Sealand"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void addNation(); } }}
              />
              <div className="flex gap-2">
                <input
                  className={`${input} text-sm`}
                  disabled={busy}
                  placeholder="Own flag links, comma-separated (optional)"
                  value={flagUrl}
                  onChange={(e) => setFlagUrl(e.target.value)}
                />
                <Button variant="sim" disabled={busy || !name.trim()} onClick={() => { void addNation(); }} className="sim-btn-start sim-text h-11 shrink-0 px-4">
                  {busy ? "…" : "ADD"}
                </Button>
              </div>
              {busy && <p className="sim-text text-xs opacity-70">{progress ? `Finding the flag for ${progress} — one at a time.` : "Finding the flag… this can take up to a minute."}</p>}
              {[...rows]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((r) => (
                  <div key={r.id} className="flex items-center gap-3">
                    <Flag src={r.flag_url} alt={`${r.name} flag`} className="h-8 w-12 " />
                    <span className="sim-text min-w-0 flex-1 leading-tight [overflow-wrap:anywhere]">{r.name}</span>
                    <Button variant="sim" disabled={busy} onClick={() => del(r.id)} className="sim-text text-sm opacity-80" aria-label={`Delete ${r.name}`}>
                      ✕
                    </Button>
                  </div>
                ))}
            </div>
          ) : (
            <p className="sim-text text-sm">Sign in to add your own nations.</p>
          ))}
        {msg && <p className="sim-text sim-error text-sm">{msg}</p>}
      </div>
    </div>
  );
}
