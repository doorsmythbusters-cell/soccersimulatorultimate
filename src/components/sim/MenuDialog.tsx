import { Button } from "@/components/ui/button";
import { useState } from "react";
import type { User } from "@supabase/supabase-js";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { addCustomNation } from "@/lib/nations.functions";
import type { CustomRow } from "@/lib/sim-store";
import { ArrowLeftRight, Scale, History, Zap, Shuffle, Timer, Trophy, Volume2, VolumeX } from "lucide-react";
import { playSound, unlockAudio } from "@/lib/sim-audio";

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
  const add = useServerFn(addCustomNation);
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
  const addNation = async () => {
    const names = name.split(",").map((s) => s.trim()).filter(Boolean);
    if (!names.length) return;
    const flags = flagUrl.split(",").map((s) => s.trim()).filter(Boolean);
    setBusy(true);
    setMsg("");
    const failed: string[] = [];
    for (let i = 0; i < names.length; i++) {
      setProgress(names.length > 1 ? `${i + 1}/${names.length}: ${names[i]}` : "");
      try {
        await add({ data: { name: names[i]!, flagUrl: flags[i] || undefined } });
        reload();
      } catch (e) {
        failed.push(`${names[i]} — ${e instanceof Error ? e.message : "Failed"}`);
      }
    }
    setProgress("");
    setBusy(false);
    setName("");
    setFlagUrl("");
    if (failed.length) setMsg(failed.join(" · "));
  };
  const del = async (id: string) => {
    await supabase.from("custom_nations").delete().eq("id", id);
    reload();
  };
  const input = "sim-select sim-text h-11 w-full px-3 text-base placeholder:opacity-60";

  return (
    <div className="sim-overlay fixed inset-0 z-50 flex items-center justify-center p-3" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Menu" className="sim-panel sim-root flex max-h-[92dvh] w-full max-w-md flex-col gap-3 overflow-y-auto p-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <span className="sim-text text-2xl">MENU</span>
          <Button variant="sim" onClick={onClose} className="sim-box sim-text h-9 w-9 text-lg" aria-label="Close">
            ✕
          </Button>
        </div>
        <Link to="/tournament" onClick={() => { unlockAudio(); playSound("click"); onClose(); }} className="sim-btn-gold flex h-11 items-center justify-center text-base">
          🏆 TOURNAMENT MODE
        </Link>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="sim" onClick={onMatchCentre} className="sim-box sim-text flex h-11 items-center justify-center gap-2 text-xs"><History size={16} /> MATCH CENTRE</Button>
          <Button variant="sim" onClick={onSound} aria-pressed={sound} className="sim-tab-off sim-text flex h-11 items-center justify-center gap-2 text-xs">{sound ? <Volume2 size={16}/> : <VolumeX size={16}/>} SOUND {sound ? "ON" : "OFF"}</Button>
          <Button variant="sim" disabled={live} onClick={onSwap} className="sim-tab-off sim-text flex h-11 items-center justify-center gap-2 text-xs"><ArrowLeftRight size={16}/> SWAP SIDES</Button>
          <Button variant="sim" disabled={live} onClick={onBalanced} className="sim-tab-off sim-text flex h-11 items-center justify-center gap-2 text-xs"><Scale size={16}/> BALANCED RIVAL</Button>
          <Button variant="sim" disabled={live} onClick={onInstant} className="sim-tab-off sim-text flex h-11 items-center justify-center gap-2 text-xs"><Zap size={16}/> INSTANT RESULT</Button>
          <Button variant="sim" disabled={live} onClick={onSurprise} className="sim-tab-off sim-text flex h-11 items-center justify-center gap-2 text-xs"><Shuffle size={16}/> SURPRISE MATCH</Button>
          <Button variant="sim" disabled={live} onClick={onExtraTime} className="sim-tab-off sim-text flex h-11 items-center justify-center gap-2 text-xs"><Timer size={16}/> EXTRA TIME: {extraTime ? "ON" : "OFF"}</Button>
          <Link to="/league" onClick={() => { unlockAudio(); playSound("click"); onClose(); }} className="sim-tab-off sim-text flex h-11 items-center justify-center gap-2 rounded text-xs"><Trophy size={16}/> LEAGUE & GROUPS</Link>
        </div>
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
              {t === "account" ? "ACCOUNT" : "MY NATIONS"}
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
                SIGN OUT
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <input className={input} placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <input className={input} placeholder="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <Button variant="sim" disabled={busy} onClick={auth} className="sim-btn-start sim-text h-11">
                {mode === "in" ? "SIGN IN" : "CREATE ACCOUNT"}
              </Button>
              <Button variant="sim" onClick={google} className="sim-btn-back sim-text h-11 rounded">
                CONTINUE WITH GOOGLE
              </Button>
              <Button variant="sim" onClick={() => setMode(mode === "in" ? "up" : "in")} className="sim-text text-sm underline">
                {mode === "in" ? "No account? Create one" : "Have an account? Sign in"}
              </Button>
            </div>
          ))}

        {tab === "nations" &&
          (user ? (
            <div className="flex flex-col gap-3">
              <p className="sim-text text-xs opacity-80">
                Type any nation, island or micronation — AI finds its flag, including unofficial ones. If none exists, it designs one.
                Separate several with commas to add them all in one go.
              </p>
              <input
                className={input}
                placeholder="e.g. Little Saint James, Sealand"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addNation()}
              />
              <div className="flex gap-2">
                <input
                  className={`${input} text-sm`}
                  placeholder="Own flag links, comma-separated (optional)"
                  value={flagUrl}
                  onChange={(e) => setFlagUrl(e.target.value)}
                />
                <Button variant="sim" disabled={busy} onClick={addNation} className="sim-btn-start sim-text h-11 shrink-0 px-4">
                  {busy ? "…" : "ADD"}
                </Button>
              </div>
              {busy && <p className="sim-text text-xs opacity-70">{progress ? `Finding the flag for ${progress} — one at a time.` : "Finding the flag… this can take up to a minute."}</p>}
              {[...rows]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((r) => (
                  <div key={r.id} className="flex items-center gap-3">
                    <img src={r.flag_url} alt={`${r.name} flag`} className="h-8 w-12 object-contain" />
                    <span className="sim-text min-w-0 flex-1 leading-tight [overflow-wrap:anywhere]">{r.name.toUpperCase()}</span>
                    <Button variant="sim" onClick={() => del(r.id)} className="sim-text text-sm opacity-80" aria-label={`Delete ${r.name}`}>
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
