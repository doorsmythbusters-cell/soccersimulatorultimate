export const SOUND_KEY = "matchday-sounds-v1";
let context: AudioContext | undefined;
let enabled = true;
let lastClick = -Infinity;

export function soundsEnabled() {
  try { return localStorage.getItem(SOUND_KEY) !== "false"; } catch { return true; }
}
export function setSoundsEnabled(value: boolean) {
  enabled = value;
  try { localStorage.setItem(SOUND_KEY, String(value)); } catch { /* optional preference */ }
  if (value) unlockAudio();
}
export function unlockAudio() {
  if (typeof window === "undefined") return;
  enabled = soundsEnabled();
  if (!enabled) return;
  try { context ??= new AudioContext(); void context.resume().catch(() => {}); } catch { /* no audio support */ }
}
export function playSound(kind: "click" | "goal") {
  if (!enabled || !context) return;
  const ctx = context;
  if (kind === "click") {
    if (ctx.currentTime - lastClick < .04) return;
    lastClick = ctx.currentTime;
  }
  const tone = (frequency: number, offset: number, duration: number, level: number, overtone = false) => {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    const time = ctx.currentTime + offset;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, time);
    if (kind === "click") oscillator.frequency.exponentialRampToValueAtTime(frequency * .56, time + duration);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + (overtone ? .002 : kind === "click" ? .004 : .012));
    gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(time);
    oscillator.stop(time + duration + .015);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  };
  if (kind === "click") {
    // Quiet, rounded tactile pop with a tiny glass overtone; no harsh beep.
    tone(620, 0, .024, .035);
    tone(1860, 0, .01, .002, true);
    return;
  }
  // Original, restrained C-major completion chime with a softer attack and decay.
  for (const [index, frequency] of [523.25, 659.25, 783.99].entries()) {
    tone(frequency, index * .085, .5 + index * .12, .032 - index * .004);
    tone(frequency * 2, index * .085, .18, .0018, true);
  }
}