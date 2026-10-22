import { useEffect, useRef, useState } from "react";
import { appendHistory, HISTORY_KEY, parseHistory, savedResult, type SavedMatch } from "@/lib/match-history";
import type { MatchState } from "@/lib/engine";
import type { Nation } from "@/lib/nations";
import { playSound, setSoundsEnabled, soundsEnabled, unlockAudio } from "@/lib/sim-audio";

export function useMatchExtras(match: MatchState | null, running: boolean) {
  const [history, setHistory] = useState<SavedMatch[]>([]);
  const [sound, setSound] = useState(false);
  const lastEvent = useRef("");
  const gameId = useRef("");
  useEffect(() => {
    try { setHistory(parseHistory(localStorage.getItem(HISTORY_KEY))); setSound(soundsEnabled()); } catch { /* storage unavailable */ }
  }, []);
  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    setSoundsEnabled(next);
  };
  useEffect(() => {
    if (!match) { lastEvent.current = ""; return; }
    const e = match.events[0];
    if (!e) return;
    const signature = `${e.minute}-${e.extra}-${e.type}-${e.teamId}-${match.events.length}`;
    if (lastEvent.current === signature) return;
    lastEvent.current = signature;
    if (sound && running && e.type === "goal") playSound("goal");
  }, [match, running, sound]);
  const begin = () => { gameId.current = crypto.randomUUID(); lastEvent.current = ""; unlockAudio(); };
  const archive = (home: Nation, away: Nation, result: MatchState, pens: SavedMatch["pens"]) => {
    if (!gameId.current) return;
    const entry = savedResult(gameId.current, Date.now(), home, away, result, pens);
    setHistory((current) => {
      let stored = current;
      try { stored = parseHistory(localStorage.getItem(HISTORY_KEY)); } catch { /* session only */ }
      const next = appendHistory(stored, entry);
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch { /* session only */ }
      return next;
    });
  };
  return { history, sound, toggleSound, begin, archive, unlockAudio };
}