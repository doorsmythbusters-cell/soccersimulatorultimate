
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

async function commonsUrl(title: string): Promise<string | null> {
  const t = title.replace(/^File:/i, "").trim();
  if (!t) return null;

  const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url&iiurlwidth=320&redirects=1&titles=${encodeURIComponent("File:" + t)}`;

  const r = await fetch(u, {
    headers: { "User-Agent": "MatchdaySim/1.0" },
  });

  if (!r.ok) return null;

  const j = await r.json() as {
    query?: {
      pages?: Record<string, {
        missing?: string;
        imageinfo?: { thumburl?: string; url?: string }[];
      }>;
    };
  };

  const page = Object.values(j.query?.pages ?? {})[0];

  if (!page || "missing" in page) return null;

  return page.imageinfo?.[0]?.thumburl ??
    page.imageinfo?.[0]?.url ?? null;
}

const GENERIC = new Set([
  "the", "of", "and", "island", "islands",
  "flag", "republic", "svg", "png",
]);

const tokens = (x: string) =>
  x.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\bst\b\.?/g, "saint")
    .split(/[^a-z]+/)
    .filter((t) => t.length >= 3 && !GENERIC.has(t));

function relevantTo(title: string, names: string[]) {
  const tt = new Set(tokens(title));

  return names.some((n) => {
    const nt = tokens(n);
    return nt.length > 0 &&
      nt.filter((t) => tt.has(t)).length >= Math.ceil(nt.length * 0.6);
  });
}

async function commonsSearch(
  q: string,
  names: string[]
): Promise<string | null> {
  const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&list=search&srnamespace=6&srlimit=10&srsearch=${encodeURIComponent(q)}`;

  const r = await fetch(u, {
    headers: { "User-Agent": "MatchdaySim/1.0" },
  });

  if (!r.ok) return null;

  const j = await r.json() as {
    query?: { search?: { title: string }[] };
  };

  const hits = (j.query?.search ?? [])
    .map((h) => h.title)
    .filter((t) =>
      /flag/i.test(t) &&
      !/map|locator|cartograph/i.test(t) &&
      /\.(svg|png|jpe?g)$/i.test(t) &&
      relevantTo(t, names)
    );

  for (const h of hits.slice(0, 3)) {
    const url = await commonsUrl(h);
    if (url) return url;
  }

  return null;
}

export async function identifyNation(
  input: string,
  ownFlagUrl?: string
) {
  const clean = input.trim();

  if (!clean) {
    throw new Error("Enter a place name.");
  }

  const info: z.infer<typeof schema> = {
    name: clean,
    short:
      clean.replace(/[^a-zA-Z]/g, "").slice(0, 3).toUpperCase() || "NAT",
    iso2: null,
    attack: 45,
    defense: 45,
    form: 45,
    flagFiles: [
      `Flag of ${clean}.svg`,
      `Flag of ${clean}.png`,
    ],
    searchTerms: [
      `${clean} flag`,
      `Flag of ${clean}`,
    ],
  };

  const names = [info.name, clean];
  let flag: string | null = ownFlagUrl ?? null;

  if (!flag) {
    for (const f of info.flagFiles) {
      if (!relevantTo(f, names)) continue;

      flag = await commonsUrl(f);
      if (flag) break;
    }
  }

  if (!flag) {
    for (const q of info.searchTerms) {
      flag = await commonsSearch(q, names);
      if (flag) break;
    }
  }

  if (!flag) {
    throw new Error(`Couldn't find a flag for ${info.name}.`);
  }

  const clamp = (n: number) =>
    Math.max(0, Math.min(100, Math.round(n)));

  return {
    name: info.name.slice(0, 60),
    short: info.short,
    flag_url: flag,
    attack: clamp(info.attack),
    defense: clamp(info.defense),
    form: clamp(info.form),
  };
}
