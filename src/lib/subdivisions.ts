import catalog from "./subdivisions-data.json";

export const CONTINENTS = ["Africa", "Asia", "Europe", "North America", "South America", "Oceania", "Antarctica"] as const;
export type Continent = typeof CONTINENTS[number];
export const subdivisionCatalog = catalog;
export const normalizeNationName = (name: string) => name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

const ALL_SUB_NAMES = new Set<string>();
for (const list of Object.values(catalog as Record<string, { name: string; country: string }[]>)) {
  for (const e of list) {
    const formatted = e.country === "Antarctica" ? e.name : `${e.name} (${e.country})`;
    ALL_SUB_NAMES.add(normalizeNationName(formatted));
    ALL_SUB_NAMES.add(normalizeNationName(e.name));
  }
}

export function isSubdivisionName(name: string): boolean {
  const norm = normalizeNationName(name);
  return ALL_SUB_NAMES.has(norm) || /\(.*?\)$/.test(name.trim());
}

export function subdivisionNames(continent: Continent, existing: readonly string[] = []) {
  const seen = new Set(existing.map(normalizeNationName));
  return catalog[continent].flatMap((entry) => {
    const name = entry.country === "Antarctica" ? entry.name : `${entry.name} (${entry.country})`;
    const key = normalizeNationName(name);
    if (seen.has(key) || seen.has(normalizeNationName(entry.name))) return [];
    seen.add(key);
    return [name];
  });
}

export function uniqueImportNames(names: readonly string[]) {
  const seen = new Set<string>();
  return names.map((name) => name.trim()).filter((name) => {
    const key = normalizeNationName(name);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
