/** Pure helpers for adding nations without AI credits. */
export const isFlagMap = (title: string) =>
  /map|locator|outline|cartograph|location|orthographic|aerial|satellite|skyline|cityscape/i.test(title);

const FLAG_WORD =
  /(?:^|[\s_()..-])(flag|bandera|bandeira|drapeau|flagge|fahne|vlag|bandiera|flaga|lippu|flamuri|zastava|zászló|bendera)(?:$|[\s_()),.-])/i;

const NON_FLAG =
  /(?:^|[\s_-])(?:coat[\s_-]*of[\s_-]*arms|emblem|escudo|blason|wappen|seal|logo|symbol|badge|crest|insignia|armoiries)(?:$|[\s_(),.-])/i;

// Rejects real-world camera photos of flags flying, on poles, buildings, or fabric
const PHOTO_WORDS =
  /(?:^|[\s_()..-])(photo|photograph|flying|waving|flown|pole|flagpole|mast|flutter|fabric|cloth|wrinkled|folded|building|street|crowd|people|person|parade|statue|monument|memorial|scene|real)(?:$|[\s_(),.-])/i;

/**
 * Accept titles that explicitly describe a graphic flag, never maps, photos, places or symbols.
 * Commons filenames are the source of truth; search-result descriptions are not.
 */
export const isFlagTitle = (title: string) => {
  const clean = title.replace(/^File:/i, "").replace(/\.(?:svg|png|jpe?g|gif|webp)$/i, "");
  // Block camera JPEG photos of real-world scenes
  const isJpeg = /\.(?:jpe?g)$/i.test(title);
  return FLAG_WORD.test(clean) && !isFlagMap(clean) && !NON_FLAG.test(clean) && !PHOTO_WORDS.test(clean) && !isJpeg;
};

export const isPlaceholderFlag = (url: string) => url.startsWith("data:image/svg+xml");

/** Existing Commons/FlagCDN assets can be audited without downloading the image. */
export function isFlagAssetUrl(url: string) {
  if (isPlaceholderFlag(url)) return true;
  try {
    const parsed = new URL(url);
    if (parsed.hostname === "flagcdn.com") return true;
    return isFlagTitle(decodeURIComponent(parsed.pathname));
  } catch {
    return false;
  }
}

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
