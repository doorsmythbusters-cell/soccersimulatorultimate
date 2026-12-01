import { createOpenAI } from "@ai-sdk/openai";
import { streamText, Output } from "ai";
import { z } from "zod";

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

async function commonsSearch(q: string, names: string[]): Promise<string | null> {
  const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&list=search&srnamespace=6&srlimit=10&srsearch=${encodeURIComponent(q)}`;
  const r = await fetch(u, { headers: { "User-Agent": "MatchdaySim/1.0" } });
  if (!r.ok) return null;
  const hits = (j.query?.search ?? []).map((h) => h.title).filter((t) => /flag/i.test(t) && !/map|locator|cartograph/i.test(t) && /\.(svg|png|jpe?g)$/i.test(t) && relevantTo(t, names));
  const hits = (j.query?.search ?? []).map((h) => h.title).filter((t) => /flag/i.test(t) && /\.(svg|png|jpe?g)$/i.test(t) && relevantTo(t, names));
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

export async function identifyNation(input: string, ownFlagUrl?: string) {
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
    const clean = input.trim();
    info = {
      name: clean,
      short: clean.replace(/[^a-zA-Z]/g, "").slice(0, 3).toUpperCase() || "NAT",
      iso2: null,
      attack: 45,
      defense: 45,
      form: 45,
      flagFiles: [`Flag of ${clean}.svg`, `Flag of ${clean}.png`],
      searchTerms: [`${clean} flag`, `Flag of ${clean}`],
    };
  }
  // Unofficial / specific flags first (Commons), then ISO, then search.
  let flag: string | null = ownFlagUrl ?? null;
  if (!flag) for (const f of info.flagFiles.filter((f) => relevantTo(f, names) && !/map|locator|cartograph/i.test(f))) if ((flag = await commonsUrl(f))) break;
  if (!flag) for (const f of info.flagFiles.filter((f) => relevantTo(f, names))) if ((flag = await commonsUrl(f))) break;
  if (!flag) for (const q of info.searchTerms) if ((flag = await commonsSearch(q, names))) break;
  if (!flag && info.iso2 && (await flagcdnOk(info.iso2.toLowerCase()))) flag = `https://flagcdn.com/w320/${info.iso2.toLowerCase()}.png`;
  // No real (even unofficial) flag exists online: have AI design an unofficial one
  // rather than falling back to the parent territory's flag.
  if (!flag) flag = await generateFlag(apiKey, info.name).catch(() => null);
  if (!flag) for (const f of info.flagFiles) if ((flag = await commonsUrl(f))) break;
  if (!flag) flag = await commonsSearch(`Flag of ${info.name}`, []);
  if (!flag) throw new Error(`Couldn't find any flag for ${info.name}.`);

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

async function generateFlag(apiKey: string, name: string): Promise<string | null> {
  const r = await fetch("https://ai.gateway.lovable.dev/v1/images/generations", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "openai/gpt-image-2.5-sunburst",
      prompt: `A flat, unofficial national flag for "${name}", designed like a real vexillological flag: simple bold shapes and colours inspired by its geography and identity, full-bleed 3:2 rectangle filling the entire image edge to edge, no border, no pole, no text, no lettering, no background, no waving, no shadows.`,
      size: "1536x1024",
      quality: "low",
      output_format: "jpeg",
      output_compression: 60,
    }),
  });
  if (!r.ok) return null;
  const j = (await r.json()) as { data?: { b64_json?: string }[] };
  const b64 = j.data?.[0]?.b64_json;
  return b64 ? `data:image/jpeg;base64,${b64}` : null;
}
