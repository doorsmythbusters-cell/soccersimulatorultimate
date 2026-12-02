import { createOpenAI } from "@ai-sdk/openai";
import { streamText, Output } from "ai";
import { z } from "zod";
import catalog from "./subdivisions-data.json";
import { isFlagMap, freeRating, shortCode, placeholderFlag } from "./nation-free";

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
- flagFiles: up to 6 likely Wikimedia Commons file titles for its flag, most likely first, WITHOUT the "File:" prefix, e.g. "Flag of Sealand.svg". For places with no official flag (private islands, unofficial regions, uninhabited islands) include unofficial, proposed, local, historical or fictional flags, e.g. "Flag of Little Saint James (unofficial).svg", "Proposed flag of X.svg", "Flag of X (local).svg". If the island belongs to a territory, also include the parent territory's flag file last as a fallback (e.g. "Flag of the United States Virgin Islands.svg").
- searchTerms: 2-4 short search phrases to find its flag on Wikimedia Commons, e.g. "Little Saint James flag".`;

async function commonsUrl(title: string): Promise<string | null> {
  const t = title.replace(/^File:/i, "").trim();
  if (!t) return null;
  const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url&iiurlwidth=320&redirects=1&titles=${encodeURIComponent("File:" + t)}`;
  const r = await fetch(u, { headers: { "User-Agent": "MatchdaySim/1.0" } });
  if (!r.ok) return null;
  const j = (await r.json()) as { query?: { pages?: Record<string, { missing?: string; imageinfo?: { thumburl?: string; url?: string }[] }> } };
  const page = Object.values(j.query?.pages ?? {})[0];
  if (!page || "missing" in page) return null;
  return page.imageinfo?.[0]?.thumburl ?? page.imageinfo?.[0]?.url ?? null;
}

const GENERIC = new Set(["the", "of", "and", "island", "islands", "flag", "republic", "svg", "png"]);
const tokens = (x: string) =>
  x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\bst\b\.?/g, "saint").split(/[^a-z]+/).filter((t) => t.length >= 3 && !GENERIC.has(t));
/** Title must actually be about this place (not e.g. the parent territory). */
function relevantTo(title: string, names: string[]) {
  const tt = new Set(tokens(title));
  return names.some((n) => {
    const nt = tokens(n);
    return nt.length > 0 && nt.filter((t) => tt.has(t)).length >= Math.ceil(nt.length * 0.6);
  });
}

async function commonsSearch(q: string, names: string[], strict = false): Promise<string | null> {
  const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&list=search&srnamespace=6&srlimit=10&srsearch=${encodeURIComponent(q)}`;
  const r = await fetch(u, { headers: { "User-Agent": "MatchdaySim/1.0" } });
  if (!r.ok) return null;
  const j = (await r.json()) as { query?: { search?: { title: string }[] } };
  const hits = (j.query?.search ?? []).map((h) => h.title).filter((t) => /flag/i.test(t) && /\.(svg|png|jpe?g)$/i.test(t) && !isFlagMap(t) && !(strict && /propos|unofficial|war flag|historic/i.test(t)) && relevantTo(t, names));
  hits.sort((a, b) => Number(/^File:Flag of /i.test(b)) - Number(/^File:Flag of /i.test(a)));
  for (const h of hits.slice(0, 3)) {
    const url = await commonsUrl(h);
    if (url) return url;
  }
  return null;
}

async function flagcdnOk(code: string) {
  const r = await fetch(`https://flagcdn.com/w320/${code}.png`, { method: "HEAD" });
  return r.ok;
}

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
    // drain stream
    for await (const _ of result.textStream) void _;
    info = (await result.output) as z.infer<typeof schema>;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/402/.test(msg)) throw new Error("Out of AI credits — add credits to keep creating nations.");
    if (/429/.test(msg)) throw new Error("AI is busy, try again in a moment.");
    throw new Error("The AI couldn't recognise that nation. Try a different spelling.");
  }

  // Unofficial / specific flags first (Commons), then ISO, then search.
  let flag: string | null = ownFlagUrl ?? null;
  const names = [info.name, input];
  if (!flag) for (const f of info.flagFiles.filter((f) => relevantTo(f, names) && !isFlagMap(f))) if ((flag = await commonsUrl(f))) break;
  if (!flag) for (const q of info.searchTerms) if ((flag = await commonsSearch(q, names))) break;
  if (!flag && info.iso2 && (await flagcdnOk(info.iso2.toLowerCase()))) flag = `https://flagcdn.com/w320/${info.iso2.toLowerCase()}.png`;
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

type Sub = { code: string; name: string; country: string };
const SUBS = new Map<string, Sub>();
for (const list of Object.values(catalog as Record<string, Sub[]>))
  for (const e of list) SUBS.set((e.country === "Antarctica" ? e.name : `${e.name} (${e.country})`).toLowerCase(), e);

/** Free lookup: Wikimedia/FlagCDN only, no AI credits. Returns null flag when nothing real is found. */
async function freeIdentify(input: string, ownFlagUrl?: string) {
  const sub = SUBS.get(input.trim().toLowerCase());
  const place = sub ? sub.name : input.trim();
  const names = sub ? [sub.name] : [place];
  let flag: string | null = ownFlagUrl ?? null;
  const exact = sub
    ? [`Flag of ${sub.name} (${sub.country}).svg`, `Flag of ${sub.name} Province.svg`, `Flag of ${sub.name}, ${sub.country}.svg`, `Flag of ${sub.name}.svg`]
    : [`Flag of ${place}.svg`, `Flag of the ${place}.svg`, `Flag of ${place}.png`];
  for (const t of exact) { if (flag) break; flag = await commonsUrl(t).catch(() => null); }
  if (!flag && sub && sub.code && (await flagcdnOk(sub.code.toLowerCase()).catch(() => false))) flag = `https://flagcdn.com/w320/${sub.code.toLowerCase()}.png`;
  const queries = sub ? [`Flag of ${sub.name} ${sub.country}`, `Flag of ${sub.name}`] : [`Flag of ${place}`, `${place} flag`];
  for (const q of queries) { if (flag) break; flag = await commonsSearch(q, names, Boolean(sub)).catch(() => null); }
  return {
    name: input.trim().slice(0, 60),
    short: shortCode(place),
    flag_url: flag,
    ...freeRating(input, Boolean(sub)),
  };
}

export async function identifyNation(input: string, ownFlagUrl?: string) {
  const free = await freeIdentify(input, ownFlagUrl);
  if (free.flag_url) return { ...free, flag_url: free.flag_url };
  // Continent subdivisions never use AI; typed names try AI once, then fall back.
  if (!SUBS.has(input.trim().toLowerCase())) {
    try { return await aiIdentify(input, ownFlagUrl); } catch { /* out of credits or AI error: use free result */ }
  }
  return { ...free, flag_url: placeholderFlag(free.name) };
}
