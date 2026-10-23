import { describe, expect, it } from "vitest";
import { NATIONS, PHOTO_FLAGS, SHARP_FLAGS, flagSrc } from "@/lib/nations";

describe("exact flag designs", () => {
  it("uses a verified sharp original for Alabama", () => {
    const alabama = NATIONS.find((nation) => nation.id === "x-alabama");
    if (!alabama) throw new Error("Alabama is missing");
    expect(SHARP_FLAGS[alabama.id]).toMatch(/\/x-alabama\.svg$/);
    expect(flagSrc(alabama)).toBe(SHARP_FLAGS[alabama.id]);
    expect(flagSrc(alabama)).not.toBe(PHOTO_FLAGS[alabama.id]);
  });

  it.each(["x-aarhus", "x-european-union", "x-minnesota", "x-nara", "x-new-jersey"])(
    "retains the exact photo for %s instead of a different design",
    (id) => {
      const nation = NATIONS.find((entry) => entry.id === id);
      if (!nation) throw new Error(`Missing nation: ${id}`);
      expect(SHARP_FLAGS[id]).toBeUndefined();
      expect(PHOTO_FLAGS[id]).toMatch(/^\/__l5e\/assets-v1\//);
      expect(flagSrc(nation)).toBe(PHOTO_FLAGS[id]);
    },
  );
});