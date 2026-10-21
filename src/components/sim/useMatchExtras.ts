import { useEffect, useRef, useState } from "react";
import { appendHistory, HISTORY_KEY, parseHistory, savedResult, type SavedMatch } from "@/lib/match-history";
import type { MatchState } from "@/lib/engine";
import type { Nation } from "@/lib/nations";

const SOUND_KEY = "matchday-sounds-v1";
export function useMatchExtras(match: MatchState | null, running: boolean) {
  const [history, setHistory] = useState<SavedMatch[]>([]);
  const [sound, setSound] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const lastEvent = useRef("");
  const gameId = useRef("");
  useEffect(() => {
    try { setHistory(parseHistory(localStorage.getItem(HISTORY_KEY))); setSound(localStorage.getItem(SOUND_KEY) === "true"); } catch { /* storage unavailable */ }
    return () => { void audio.current?.close(); };
  }, []);
  const unlockAudio = () => {
    if (!sound) return;
    try { audio.current ??= new AudioContext(); void audio.current.resume().catch(() => {}); } catch { /* unsupported */ }
  };
  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    try {
      localStorage.setItem(SOUND_KEY, String(next));
      if (next) { audio.current ??= new AudioContext(); void audio.current.resume().catch(() => {}); }
    } catch { /* optional audio */ }
  };
  useEffect(() => {
    if (!match) { lastEvent.current = ""; return; }
    const e = match.events[0];
    if (!e) return;
    const signature = `${e.minute}-${e.extra}-${e.type}-${e.teamId}-${match.events.length}`;
    if (lastEvent.current === signature) return;
    lastEvent.current = signature;
    const ctx = audio.current;
    if (!sound || !running || !ctx || ctx.state !== "running") return;
    const notes = e.type === "goal" ? [523, 659, 784] : e.type === "var" ? [330, 220] : e.type === "fulltime" ? [784, 659, 523] : [];
    for (const [i, frequency] of notes.entries()) {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime + i * .1;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(.06, t + .01);
      gain.gain.exponentialRampToValueAtTime(.001, t + .18);
      oscillator.connect(gain); gain.connect(ctx.destination);
      oscillator.start(t); oscillator.stop(t + .2);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    }
  }, [match, running, sound]);
  const begin = () => { gameId.current = crypto.randomUUID(); lastEvent.current = ""; unlockAudio(); };
  const archive = (home: Nation, away: Nation, result: MatchState, pens: SavedMatch["pens"]) => {
    if (!gameId.current) return;
    const entry = savedResult(gameId.current, Date.now(), home, away, result, pens);
    const next = appendHistory(history, entry);
    setHistory(next);
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch { /* keep this session's history */ }
  };
  return { history, sound, toggleSound, begin, archive, unlockAudio };
}