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

const TINCTURES = [
  { primary: "#1e3a8a", metal: "#fbbf24", name: "azure-gold" },
  { primary: "#991b1b", metal: "#fef08a", name: "gules-or" },
  { primary: "#065f46", metal: "#ffffff", name: "vert-argent" },
  { primary: "#1f2937", metal: "#e5e7eb", name: "sable-argent" },
  { primary: "#581c87", metal: "#fde047", name: "purpure-or" },
  { primary: "#0369a1", metal: "#ffffff", name: "sky-argent" },
  { primary: "#b91c1c", metal: "#ffffff", name: "crimson-argent" },
];

/** Clean heraldic shield flag used when no real or fan-made flag is found. */
export function placeholderFlag(name: string) {
  const h = hash(name);
  const t = TINCTURES[h % TINCTURES.length] ?? TINCTURES[0]!;
  const secondary = t.metal === "#ffffff" ? "#0f172a" : "#1e293b";
  const clean = name.replace(/\(.*?\)/g, "").replace(/[^a-zA-Z]/g, "").trim();
  const code = (clean.slice(0, 2) || "RG").toUpperCase();

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200" viewBox="0 0 300 200">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${t.primary}"/>
      <stop offset="100%" stop-color="${secondary}"/>
    </linearGradient>
  </defs>
  <rect width="300" height="200" fill="url(#bg)"/>
  <rect x="6" y="6" width="288" height="188" fill="none" stroke="${t.metal}" stroke-width="2" stroke-opacity="0.35" rx="4"/>
  <g transform="translate(150, 100)">
    <path d="M -36 -45 L 36 -45 L 36 0 C 36 28 0 48 0 48 C 0 48 -36 28 -36 0 Z" fill="${t.metal}"/>
    <path d="M -32 -41 L 32 -41 L 32 0 C 32 24 0 42 0 42 C 0 42 -32 24 -32 0 Z" fill="${t.primary}"/>
    <path d="M 0 -28 L 22 -6 L 14 0 L 0 -14 L -14 0 L -22 -6 Z" fill="${t.metal}"/>
    <text x="0" y="22" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="800" fill="${t.metal}" text-anchor="middle" letter-spacing="1">${code}</text>
  </g>
</svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
