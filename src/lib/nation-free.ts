/** Pure helpers for adding nations without AI credits. */
export const isFlagMap = (title: string) => /map|locator|outline|cartograph|location|orthographic/i.test(title);

const hash = (s: string) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};

/** Deterministic local ratings: subdivisions/regions sit lower than typed places. */
export function freeRating(name: string, subdivision: boolean) {
  const h = hash(name.toLowerCase());
  const base = subdivision ? 22 : 30;
  const at = (shift: number) => base + ((h >>> shift) % 21);
  return { attack: at(0), defense: at(7), form: at(14) };
}

export function shortCode(name: string) {
  const words = name.replace(/\(.*?\)/g, "").normalize("NFD").replace(/[^A-Za-z ]/g, "").trim().split(/\s+/).filter(Boolean);
  const code = words.length >= 3 ? words.slice(0, 3).map((w) => w[0]).join("") : (words.join("") || "XXX").slice(0, 3);
  return code.toUpperCase().padEnd(3, "X");
}

/** Neutral two-colour placeholder flag used when no real flag is found. */
export function placeholderFlag(name: string) {
  const h = hash(name);
  const a = `hsl(${h % 360} 55% 42%)`;
  const b = `hsl(${(h >>> 9) % 360} 60% 88%)`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200" viewBox="0 0 3 2"><rect width="3" height="2" fill="${b}"/><rect width="3" height="0.667" fill="${a}"/><rect y="1.333" width="3" height="0.667" fill="${a}"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
