export const SOUND_KEY = "matchday-sounds-v1";
let context: AudioContext | undefined;
let enabled = true;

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
  const notes = kind === "goal" ? [784, 1047] : [620];
  for (const [i, frequency] of notes.entries()) {
    const oscillator = ctx.createOscillator(), gain = ctx.createGain();
    const t = ctx.currentTime + i * .075;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, t);
    if (kind === "click") oscillator.frequency.exponentialRampToValueAtTime(420, t + .045);
    const duration = kind === "goal" ? .5 : .065;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(kind === "goal" ? .045 : .025, t + .006);
    gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
    oscillator.connect(gain); gain.connect(ctx.destination);
    oscillator.start(t); oscillator.stop(t + duration);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  }
}