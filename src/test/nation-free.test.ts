import { describe, it, expect } from "vitest";
import { isFlagMap, isFlagTitle, isFlagAssetUrl, freeRating, shortCode, placeholderFlag } from "@/lib/nation-free";

describe("free nation helpers", () => {
  it("rejects flag maps but keeps real flags", () => {
    expect(isFlagMap("File:Flag map of Texas.svg")).toBe(true);
    expect(isFlagMap("Locator map of Bavaria.png")).toBe(true);
    expect(isFlagMap("Flag of Texas.svg")).toBe(false);
  });
  it("accepts only explicit flag artwork, including proposed and fan-made flags", () => {
    expect(isFlagTitle("File:Flag of Bavaria (lozengy).svg")).toBe(true);
    expect(isFlagTitle("File:Proposed flag of Adélie Land.svg")).toBe(true);
    expect(isFlagTitle("File:Fan-made flag of Ross Dependency.png")).toBe(true);
    expect(isFlagTitle("File:Flag_map_of_Texas.svg")).toBe(false);
    expect(isFlagTitle("File:Coat of arms of Bavaria.svg")).toBe(false);
    expect(isFlagTitle("File:Emblem of Tokyo.svg")).toBe(false);
    expect(isFlagTitle("File:Bavaria skyline.jpg")).toBe(false);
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
