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
  const tone = (frequency: number, offset: number, duration: number, level: number, overtone = false) => {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    const time = ctx.currentTime + offset;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, time);
    if (kind === "click") oscillator.frequency.exponentialRampToValueAtTime(frequency * .65, time + duration);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + (overtone ? .003 : .006));
    gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(time);
    oscillator.stop(time + duration + .015);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  };
  if (kind === "click") {
    // A short low body plus a delicate glass tap, rather than an electronic beep.
    tone(280, 0, .055, .045);
    tone(1680, 0, .028, .009, true);
    return;
  }
  // An original rising major triad with soft bell overtones and a lingering tail.
  for (const [index, frequency] of [659.25, 830.61, 987.77].entries()) {
    tone(frequency, index * .085, .85, .036);
    tone(frequency * 2, index * .085, .38, .008, true);
  }
}