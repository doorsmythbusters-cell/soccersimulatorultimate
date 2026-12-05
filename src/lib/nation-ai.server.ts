import { createOpenAI } from "@ai-sdk/openai";
import { streamText, Output } from "ai";
import { z } from "zod";
import catalog from "./subdivisions-data.json";
import { isFlagTitle, isPlaceholderFlag, freeRating, shortCode, placeholderFlag } from "./nation-free";

const schema = z.object({
  name: z.string(),
  short: z.string(),
  iso2: z.string().nullable(),
  attack: z.number(),
  defense: z.number(),
  form: z.number(),
  flagFiles: z.array(z.string()),
  searchTerms: z.array(z.string()),
});

const INSTRUCTIONS = `You identify any nation, territory, island, region, micronation, private island or fictional place a user types, for a football simulator.
Return:
- name: proper English name.
- short: 3-letter uppercase football code (FIFA code if one exists, otherwise invent a sensible one).
- iso2: lowercase ISO 3166-1 alpha-2 code ONLY if the place is an official country/territory with its own ISO code (e.g. "fo", "gb-sct" style codes allowed for UK nations). Otherwise null.
- attack, defense, form: 0-100 realistic football strength (tiny islands ~5-30, giants ~85-95).
- flagFiles: up to 6 likely Wikimedia Commons file titles for its flag, most likely first, WITHOUT the "File:" prefix, e.g. "Flag of Sealand.svg". For places with no official flag (private islands, unofficial regions, uninhabited islands) include unofficial, proposed, local, historical or fictional flags, e.g. "Flag of Little Saint James (unofficial).svg", "Proposed flag of X.svg", "Flag of X (local).svg".
- searchTerms: 2-4 short search phrases to find its flag on Wikimedia Commons, e.g. "Little Saint James flag".`;

const UA = { "User-Agent": "MatchdaySimApp/1.0 (https://soccersimulatorultimate.lovable.app)" };

/** Fetch with one polite retry when Wikimedia rate-limits us. */
async function commonsFetch(u: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(u, { headers: UA });
    if (r.status !== 429 && r.status !== 503) return r;
    await new Promise((res) => setTimeout(res, 800 * (attempt + 1)));
  }
  return null;
}

type Pages = {
  normalized?: { from: string; to: string }[];
  redirects?: { from: string; to: string }[];
  pages?: Record<string, { title?: string; missing?: string; imageinfo?: { thumburl?: string; url?: string }[] }>;
};

/** Resolve many Commons file titles in one request; returns the first usable one in candidate order. */
async function commonsFirst(titles: string[], names?: string[]): Promise<string | null> {
  const clean = [...new Set(titles.map((t) => t.replace(/^File:/i, "").trim()).filter((t) => t && isFlagTitle(t)))];
  for (let i = 0; i < clean.length; i += 40) {
    const chunk = clean.slice(i, i + 40);
    const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url&iiurlwidth=320&redirects=1&titles=${encodeURIComponent(chunk.map((t) => "File:" + t).join("|"))}`;
    const r = await commonsFetch(u);
    if (!r?.ok) continue;
    const q = ((await r.json()) as { query?: Pages }).query ?? {};
    const follow = (list: { from: string; to: string }[] | undefined, t: string) => list?.find((x) => x.from === t)?.to ?? t;
    const byTitle = new Map(Object.values(q.pages ?? {}).map((p) => [p.title ?? "", p]));
    for (const t of chunk) {
      const page = byTitle.get(follow(q.redirects, follow(q.normalized, "File:" + t)));
      if (!page || "missing" in page) continue;
      const url = page.imageinfo?.[0]?.thumburl ?? page.imageinfo?.[0]?.url;
      if (!url) continue;
      if (names) {
        // Commons redirects can silently replace a regional flag with a national one.
        const filename = decodeURIComponent(new URL(url).pathname.split("/").pop() ?? "");
        if (!isFlagTitle(filename) || !relevantTo(filename, names)) continue;
      }
      return url;
    }
  }
  return null;
}

const commonsUrl = (title: string, names?: string[]) => commonsFirst([title], names);

const GENERIC = new Set(["the", "of", "and", "island", "islands", "flag", "republic", "svg", "png", "gif", "de", "la", "del", "do", "da", "provincia", "estado", "region", "voblast"]);
const tokens = (x: string) =>
  x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\bst\b\.?/g, "saint").split(/[^a-z]+/).filter((t) => t.length >= 3 && !GENERIC.has(t));

/** Title must actually be about this place (not the parent country). */
function relevantTo(title: string, names: string[]) {
  const tt = new Set(tokens(title));
  return names.some((n) => {
    const nt = tokens(n);
    return nt.length > 0 && nt.every((t) => tt.has(t));
  });
}

async function commonsSearch(q: string, names: string[]): Promise<string | null> {
  const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&list=search&srnamespace=6&srlimit=15&srsearch=${encodeURIComponent(q)}`;
  const r = await commonsFetch(u);
  if (!r?.ok) return null;
  const j = (await r.json()) as { query?: { search?: { title: string }[] } };
  const hits = (j.query?.search ?? []).map((h) => h.title).filter((t) =>
    isFlagTitle(t) &&
    /\.(svg|png|gif|webp)$/i.test(t) &&
    relevantTo(t, names)
  );
  // Prefer conventional flag titles, then proposed, unofficial and fan-made designs.
  const score = (title: string) =>
    /(proposed|unofficial|fan[ _-]?made|alternative)/i.test(title) ? 0 : 1;
  hits.sort((a, b) => score(b) - score(a));
  return commonsFirst(hits.slice(0, 8), names);
}

async function flagcdnOk(code: string) {
  const r = await fetch(`https://flagcdn.com/w320/${code}.png`, { method: "HEAD" });
  return r.ok;
}

const SUBDIVISION_OVERRIDES: Record<string, string> = {
  // Antarctica sectors
  "AQ-2": "Proposed flag of the Australian Antarctic Territory.svg",
  "AQ-3": "Flag of the British Antarctic Territory.svg",
  "AQ-4": "Flag of Magallanes y la Antártica Chilena, Chile.svg",
  "AQ-8": "Proposed flag of Antarctica (Graham Bartram).svg",

  // German states
  "DE-BY": "Flag of Bavaria (lozengy).svg",
  "DE-BW": "Flag of Baden-Württemberg.svg",
  "DE-NW": "Flag of North Rhine-Westphalia.svg",
  "DE-SN": "Flag of Saxony.svg",
  "DE-HE": "Flag of Hesse.svg",
  "DE-NI": "Flag of Lower Saxony.svg",
  "DE-TH": "Flag of Thuringia.svg",
  "DE-RP": "Flag of Rhineland-Palatinate.svg",
  "DE-ST": "Flag of Saxony-Anhalt.svg",

  // Spanish autonomous communities
  "ES-CT": "Flag of Catalonia.svg",
  "ES-AN": "Flag of Andalusia.svg",
  "ES-PV": "Flag of the Basque Country.svg",
  "ES-GA": "Flag of Galicia.svg",
  "ES-VC": "Flag of the Valencian Community.svg",
  "ES-MD": "Flag of the Community of Madrid.svg",

  // Italian regions
  "IT-25": "Flag of Lombardy.svg",
  "IT-52": "Flag of Tuscany.svg",
  "IT-72": "Flag of Campania.svg",
  "IT-82": "Flag of Sicily.svg",
  "IT-88": "Flag of Sardinia.svg",
  "IT-62": "Flag of Lazio.svg",

  // French regions
  "FR-IDF": "Flag of Île-de-France.svg",
  "FR-COR": "Flag of Corsica.svg",
  "FR-BRE": "Flag of Brittany.svg",

  // Russian federal subjects
  "RU-MOW": "Flag of Moscow.svg",
  "RU-SPE": "Flag of Saint Petersburg.svg",
  "RU-TA": "Flag of Tatarstan.svg",

  // Australian states & territories
  "AU-NSW": "Flag of New South Wales.svg",
  "AU-VIC": "Flag of Victoria (Australia).svg",
  "AU-QLD": "Flag of Queensland.svg",
  "AU-WA": "Flag of Western Australia.svg",
  "AU-SA": "Flag of South Australia.svg",
  "AU-TAS": "Flag of Tasmania.svg",
  "AU-ACT": "Flag of the Australian Capital Territory.svg",
  "AU-NT": "Flag of the Northern Territory.svg",

  // Canadian provinces & territories
  "CA-QC": "Flag of Quebec.svg",
  "CA-ON": "Flag of Ontario.svg",
  "CA-BC": "Flag of British Columbia.svg",
  "CA-AB": "Flag of Alberta.svg",
  "CA-MB": "Flag of Manitoba.svg",
  "CA-SK": "Flag of Saskatchewan.svg",
  "CA-NS": "Flag of Nova Scotia.svg",
  "CA-NB": "Flag of New Brunswick.svg",
  "CA-NL": "Flag of Newfoundland and Labrador.svg",
  "CA-PE": "Flag of Prince Edward Island.svg",
  "CA-NT": "Flag of the Northwest Territories.svg",
  "CA-YT": "Flag of Yukon.svg",
  "CA-NU": "Flag of Nunavut.svg",
};

async function aiIdentify(input: string, ownFlagUrl?: string) {
  const apiKey = process.env['LOVABLE_API_KEY'];
  if (!apiKey) throw new Error("AI is not configured.");
  const provider = createOpenAI({
    baseURL: "https://ai.gateway.lovable.dev/v1",
    apiKey,
    headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
  });
  const result = streamText({
    model: provider.responses("openai/gpt-6-astra"),
    system: INSTRUCTIONS,
    messages: [{ role: "user", content: input }],
    output: Output.object({ schema }),
    providerOptions: { openai: { store: false, forceReasoning: true, reasoningEffort: "low" } },
  });
  let info: z.infer<typeof schema>;
  try {
    for await (const _ of result.textStream) void _;
    info = (await result.output) as z.infer<typeof schema>;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/402/.test(msg)) throw new Error("Out of AI credits — add credits to keep creating nations.");
    if (/429/.test(msg)) throw new Error("AI is busy, try again in a moment.");
    throw new Error("The AI couldn't recognise that nation. Try a different spelling.");
  }

  let flag: string | null = ownFlagUrl ?? null;
  const names = [info.name, input];
  if (!flag) flag = await commonsFirst(info.flagFiles.filter((f) => relevantTo(f, names)));
  if (!flag) for (const q of info.searchTerms) if ((flag = await commonsSearch(q, names))) break;
  // A typed "Region (Country)" is a subdivision: never fall back to the country's ISO flag.
  if (!flag && info.iso2 && !/\(.+\)\s*$/.test(input) && (await flagcdnOk(info.iso2.toLowerCase()))) flag = `https://flagcdn.com/w320/${info.iso2.toLowerCase()}.png`;
  if (!flag) flag = placeholderFlag(info.name);

  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  return {
    name: info.name.slice(0, 60),
    short: info.short.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3) || info.name.slice(0, 3).toUpperCase(),
    flag_url: flag,
    attack: clamp(info.attack),
    defense: clamp(info.defense),
    form: clamp(info.form),
  };
}

type Sub = { code: string; name: string; country: string; type?: string };
const SUBS = new Map<string, Sub>();
for (const list of Object.values(catalog as Record<string, Sub[]>))
  for (const e of list) {
    SUBS.set((e.country === "Antarctica" ? e.name : `${e.name} (${e.country})`).toLowerCase(), e);
    if (!SUBS.has(e.name.toLowerCase())) SUBS.set(e.name.toLowerCase(), e);
  }

/** Free lookup: own regional flags, then fan-made/proposed artwork; never parent flags. */
async function freeIdentify(input: string, ownFlagUrl?: string) {
  const sub = SUBS.get(input.trim().toLowerCase());
  const place = sub ? sub.name : input.trim();
  const cleanName = place.replace(/\[.*?\]|\(.*?\)/g, "").trim();
  const baseName = cleanName.replace(/,\s*[^,]+$/, "").trim();
  const names = sub ? [cleanName, baseName, sub.name] : [cleanName, baseName];
  let flag: string | null = ownFlagUrl ?? null;

  // 1. Direct code override (Antarctica sectors + major regional flags)
  const override = sub ? SUBDIVISION_OVERRIDES[sub.code] : undefined;
  if (!flag && override) {
    flag = await commonsUrl(override).catch(() => null);
  }

  // 2. Official ISO subdivision flagcdn support (e.g. US states: us-tx, etc.)
  if (!flag && sub && sub.code && (await flagcdnOk(sub.code.toLowerCase()).catch(() => false))) {
    flag = `https://flagcdn.com/w320/${sub.code.toLowerCase()}.png`;
  }

  // 3. Exact Wikimedia Commons filename attempts (official and proposed/fan-made)
  const exact = sub
    ? [
        ...(sub.type === "Prefecture" ? [`Flag of ${cleanName} Prefecture.svg`] : []),
        `Flag of ${cleanName} (${sub.country}).svg`,
        `Flag of ${cleanName} Province.svg`,
        `Flag of ${cleanName} State.svg`,
        `Flag of ${cleanName} Region.svg`,
        `Flag of ${cleanName} Department.svg`,
        `Flag of ${cleanName}, ${sub.country}.svg`,
        `Flag of ${cleanName}.svg`,
        `Flag of ${baseName}.svg`,
        `Flag of the ${cleanName}.svg`,
        `Proposed flag of ${cleanName}.svg`,
        `Proposed flag of ${cleanName} (${sub.country}).svg`,
        `Unofficial flag of ${cleanName}.svg`,
      ]
    : [`Flag of ${cleanName}.svg`, `Flag of ${baseName}.svg`, `Flag of the ${cleanName}.svg`, `Flag of ${cleanName}.png`];

  if (!flag) flag = await commonsFirst(exact, sub ? names : undefined).catch(() => null);

  // 4. Commons deep search: official, local, proposed and fan-made flags only
  const queries = sub
    ? [
        `Flag of ${cleanName} ${sub.country}`,
        `"${cleanName}" flag`,
        `"${baseName}" flag`,
        `"${cleanName}" regional flag`,
        `"${cleanName}" local flag`,
        `"${cleanName}" proposed flag`,
        `"${cleanName}" unofficial flag`,
        `"${cleanName}" fan-made flag`,
        `"${cleanName}" fan made flag`,
        `Bandera de ${cleanName}`,
        `Bandeira de ${cleanName}`,
        `Drapeau ${cleanName}`,
      ]
    : [`"${cleanName}" flag`, `"${baseName}" flag`, `"${cleanName}" proposed flag`, `"${cleanName}" unofficial flag`];

  for (const q of queries) {
    if (flag) break;
    flag = await commonsSearch(q, names).catch(() => null);
  }

  // 5. Absolute last resort: neutral stand-in placeholder (NEVER the parent country flag)
  if (!flag) {
    flag = placeholderFlag(input.trim());
  }

  return {
    name: input.trim().slice(0, 60),
    short: shortCode(place),
    flag_url: flag,
    ...freeRating(input, Boolean(sub)),
  };
}

/** Refresh without AI. Subdivisions return the placeholder when no regional/fan-made flag exists so old host nation flags get cleared. */
export async function findFreeNationFlag(input: string) {
  const free = await freeIdentify(input);
  return isPlaceholderFlag(free.flag_url) && !SUBS.has(input.trim().toLowerCase()) ? null : free.flag_url;
}

export async function identifyNation(input: string, ownFlagUrl?: string) {
  const free = await freeIdentify(input, ownFlagUrl);
  if (!isPlaceholderFlag(free.flag_url)) return free;
  // Continent subdivisions never use AI; typed names try AI once, then fall back.
  if (!SUBS.has(input.trim().toLowerCase())) {
    try { return await aiIdentify(input, ownFlagUrl); } catch { /* out of credits: use free result */ }
  }
  return free;
}
