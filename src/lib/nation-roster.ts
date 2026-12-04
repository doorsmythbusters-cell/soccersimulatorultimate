import type { Nation } from "./nations";

/** Keep nations unique by ID and name-plus-flag combination. */
export function uniqueNations(nations: readonly Nation[]): Nation[] {
  const seen = new Set<string>();
  const ids = new Set<string>();
  return nations.filter((nation) => {
    const name = nation.name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
    const flagKey = (nation.flagUrl?.trim() || nation.flag || nation.id).toLowerCase();
    const compositeKey = `${name}:::${flagKey}`;

    if (seen.has(compositeKey) || ids.has(nation.id)) return false;
    seen.add(compositeKey);
    ids.add(nation.id);
    return true;
  });
}
