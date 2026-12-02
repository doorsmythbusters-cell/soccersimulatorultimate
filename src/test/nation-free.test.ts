import { describe, it, expect } from "vitest";
import { isFlagMap, freeRating, shortCode, placeholderFlag } from "@/lib/nation-free";

describe("free nation helpers", () => {
  it("rejects flag maps but keeps real flags", () => {
    expect(isFlagMap("File:Flag map of Texas.svg")).toBe(true);
    expect(isFlagMap("Locator map of Bavaria.png")).toBe(true);
    expect(isFlagMap("Flag of Texas.svg")).toBe(false);
  });
  it("gives stable ratings in range", () => {
    const r = freeRating("Adrar (Algeria)", true);
    expect(r).toEqual(freeRating("Adrar (Algeria)", true));
    for (const v of Object.values(r)) { expect(v).toBeGreaterThanOrEqual(22); expect(v).toBeLessThanOrEqual(42); }
  });
  it("makes 3-letter codes", () => {
    expect(shortCode("Little Saint James")).toBe("LSJ");
    expect(shortCode("Adrar (Algeria)")).toBe("ADR");
  });
  it("placeholder is an svg data url", () => {
    expect(placeholderFlag("X").startsWith("data:image/svg+xml")).toBe(true);
  });
});
