import type { Nation } from "./nations";

/** Keep the first entry, preserving built-in IDs and verified flags on collisions. */
export function uniqueNations(nations: readonly Nation[]): Nation[] {
  const names = new Set<string>();
  const ids = new Set<string>();
  return nations.filter((nation) => {
    const name = nation.name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
    if (names.has(name) || ids.has(nation.id)) return false;
    names.add(name);
    ids.add(nation.id);
    return true;
  });
}