import { beforeEach, describe, expect, it, vi } from "vitest";

const oscillators: { frequency: { setValueAtTime: ReturnType<typeof vi.fn>; exponentialRampToValueAtTime: ReturnType<typeof vi.fn> }; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }[] = [];
const resume = vi.fn(async () => {});
class AudioContextMock {
  currentTime = 0;
  destination = {};
  resume = resume;
  createOscillator() {
    const node = { frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, start: vi.fn(), stop: vi.fn(), connect: vi.fn(), disconnect: vi.fn() };
    oscillators.push(node);
    return node;
  }
  createGain() {
    return { gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() };
  }
}
describe("Shared simulator sounds", () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
    oscillators.length = 0;
    vi.stubGlobal("AudioContext", AudioContextMock);
  });
  it("plays a short layered click only after browser audio unlock", async () => {
    const audio = await import("@/lib/sim-audio");
    audio.playSound("click");
    expect(oscillators).toHaveLength(0);
    audio.unlockAudio();
    audio.playSound("click");
    expect(oscillators).toHaveLength(2);
    expect(oscillators[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(620, 0);
    expect(oscillators[0]?.stop).toHaveBeenCalledWith(.039);
  });
  it("plays a rising goal chime with three notes and their overtones", async () => {
    const audio = await import("@/lib/sim-audio");
    audio.unlockAudio();
    audio.playSound("goal");
    expect(oscillators).toHaveLength(6);
    expect(oscillators[4]?.frequency.setValueAtTime).toHaveBeenCalledWith(783.99, .17);
  });
  it("persists mute and suppresses both clicks and goals", async () => {
    const audio = await import("@/lib/sim-audio");
    audio.unlockAudio();
    audio.setSoundsEnabled(false);
    audio.playSound("click");
    audio.playSound("goal");
    expect(oscillators).toHaveLength(0);
    expect(localStorage.getItem(audio.SOUND_KEY)).toBe("false");
    expect(audio.soundsEnabled()).toBe(false);
    audio.setSoundsEnabled(true);
    audio.playSound("click");
    expect(oscillators).toHaveLength(2);
  });
  it("prevents stacked click sounds while leaving goal chimes available", async () => {
    const audio = await import("@/lib/sim-audio");
    audio.unlockAudio();
    audio.playSound("click");
    audio.playSound("click");
    expect(oscillators).toHaveLength(2);
    audio.playSound("goal");
    expect(oscillators).toHaveLength(8);
  });
});