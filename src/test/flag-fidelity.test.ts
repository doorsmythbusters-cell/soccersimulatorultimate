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

  it.each([
    "x-aichi-prefecture", "x-akita-prefecture", "x-ehime-prefecture", "x-hokkaido",
    "x-hyogo-prefecture", "x-ibaraki-prefecture", "x-ishikawa-prefecture",
    "x-kanagawa-prefecture", "x-mie-prefecture", "x-miyagi-prefecture",
    "x-nagano-prefecture", "x-saga-prefecture", "x-shiga-prefecture",
    "x-shimane-prefecture", "x-shizuoka-prefecture", "x-tochigi-prefecture",
    "x-yamagata-prefecture",
    "x-abkhazia", "x-antarctica", "x-czechoslovakia", "x-hamburg", "x-hesse",
    "x-moscow", "x-north-dakota", "x-ohio", "x-saint-petersburg", "x-united-nations",
    "x-barcelona", "x-chicago-illinois", "x-sealand", "x-soviet-union", "x-tibet", "x-zurich",
  ])("uses the newly photo-verified sharp original for %s", (id) => {
    const nation = NATIONS.find((entry) => entry.id === id);
    if (!nation) throw new Error(`Missing nation: ${id}`);
    expect(SHARP_FLAGS[id]).toMatch(new RegExp(`/${id}\\.svg$`));
    expect(flagSrc(nation)).toBe(SHARP_FLAGS[id]);
    expect(flagSrc(nation)).not.toBe(PHOTO_FLAGS[id]);
  });

  it.each(["x-aarhus", "x-european-union", "x-minnesota", "x-nara", "x-new-jersey"])(
    "shows %s only when it has a web flag link (no blurry photo crop)",
    (id) => {
      const n = NATIONS.find((entry) => entry.id === id);
      if (n) expect(n.flagUrl).toBeTruthy();
      expect(SHARP_FLAGS[id]).toBeUndefined();
      expect(PHOTO_FLAGS[id]).toMatch(/^\/__l5e\/assets-v1\//);
    },
  );

  it("never serves a low-quality photo crop for a built-in nation", () => {
    for (const nation of NATIONS) {
      expect(flagSrc(nation)).not.toBe(PHOTO_FLAGS[nation.id]);
    }
  });
});