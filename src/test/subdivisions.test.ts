import { describe, expect, it } from "vitest";
import { CONTINENTS, subdivisionCatalog, subdivisionNames, uniqueImportNames } from "@/lib/subdivisions";

describe("Continent subdivision imports", () => {
  it("offers all seven continents including Antarctica", () => {
    expect(CONTINENTS).toEqual(["Africa", "Asia", "Europe", "North America", "South America", "Oceania", "Antarctica"]);
    for (const continent of CONTINENTS) expect(subdivisionNames(continent).length).toBeGreaterThan(0);
  });
  it("includes every registered subdivision in the chosen continent without crossing continents", () => {
    expect(subdivisionNames("North America")).toContain("California (United States)");
    expect(subdivisionNames("North America")).not.toContain("California (Mexico)");
    expect(subdivisionNames("South America")).toContain("São Paulo (Brazil)");
    for (const continent of CONTINENTS) {
      const names = subdivisionNames(continent);
      // ISO codes can share a display name; the importer intentionally collapses them.
      const catalogNames = subdivisionCatalog[continent].map((entry) =>
        (entry.country === "Antarctica" ? entry.name : `${entry.name} (${entry.country})`).normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase(),
      );
      expect(names.length).toBe(new Set(catalogNames).size);
      expect(new Set(names).size).toBe(names.length);
      expect(names.every((name) => name.length <= 80)).toBe(true);
    }
  });
  it("represents Antarctica honestly as seven claim sectors and one unclaimed sector", () => {
    expect(subdivisionNames("Antarctica")).toHaveLength(8);
    expect(subdivisionNames("Antarctica")).toContain("Marie Byrd Land");
    expect(subdivisionCatalog.Antarctica.filter((entry) => entry.type === "Claim sector")).toHaveLength(7);
  });
  it("skips existing subdivisions and collapses repeated comma entries", () => {
    expect(subdivisionNames("North America", [" california "])).not.toContain("California (United States)");
    expect(subdivisionNames("North America", ["California (United States)"])).not.toContain("California (United States)");
    expect(uniqueImportNames([" Sealand ", "sealand", "", "Molossia"])).toEqual(["Sealand", "Molossia"]);
  });
});