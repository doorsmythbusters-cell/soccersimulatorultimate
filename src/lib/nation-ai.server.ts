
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

// World Football Elo data
const ELO_URL = "https://www.eloratings.net/World.tsv";
const TEAMS_URL = "https://www.eloratings.net/en.teams.tsv";

let eloCache: Promise<Map<string, number>> | null = null;

function normalizeName(value: string): string {
  let name = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

  const aliases: Record<string, string> = {
    "usa": "united states",
    "us": "united states",
    "america": "united states",
    "iran": "ir iran",
    "south korea": "korea republic",
    "republic of korea": "korea republic",
    "north korea": "korea dpr",
    "ivory coast": "cote d ivoire",
    "czechia": "czech republic",
    "turkiye": "turkey",
    "cape verde": "cabo verde",
    "dr congo": "congo dr",
    "drc": "congo dr",
    "democratic republic of the congo": "congo dr",
    "curacao": "curacao",
    "bosnia and herzegovina": "bosnia herzegovina",
    "uae": "united arab emirates",
    "u a e": "united arab emirates",
    "vietnam": "vietnam",
    "syria": "syria",
    "laos": "laos",
  };

  return aliases[name] ?? name;
}

async function loadEloRatings(): Promise<Map<string, number>> {
  try {
    const [ratingsResponse, teamsResponse] = await Promise.all([
      fetch(ELO_URL, {
        headers: {
          "User-Agent": "SoccerSimulatorUltimate/1.0",
          Accept: "text/tab-separated-values,text/plain",
        },
      }),
      fetch(TEAMS_URL, {
        headers: {
          "User-Agent": "SoccerSimulatorUltimate/1.0",
          Accept: "text/tab-separated-values,text/plain",
        },
      }),
    ]);

    if (!ratingsResponse.ok || !teamsResponse.ok) {
      throw new Error("Could not download football Elo data.");
    }

    const [ratingsText, teamsText] = await Promise.all([
      ratingsResponse.text(),
      teamsResponse.text(),
    ]);

    // Convert country codes into full country names.
    const teamNames = new Map<string, string>();

    for (const line of teamsText.split(/\r?\n/)) {
      const fields = line.split("\t").map((v) => v.trim());

      const codeIndex = fields.findIndex((v) =>
        /^[A-Z]{2}$/.test(v)
      );

      if (codeIndex === -1) continue;

      const countryName = fields.find(
        (v, i) =>
          i !== codeIndex &&
          /[a-z]/i.test(v) &&
          !/^[A-Z]{2}$/.test(v)
      );

      if (countryName) {
        teamNames.set(fields[codeIndex], countryName);
      }
    }

    const ratings = new Map<string, number>();

    // World.tsv:
    // Column 2 = team code
    // Column 3 = Elo rating
    for (const line of ratingsText.split(/\r?\n/)) {
      const fields = line.split("\t");

      if (fields.length < 4) continue;

      const code = fields[2]?.trim();
      const elo = Number(fields[3]);

      if (!code || !Number.isFinite(elo)) continue;

      const countryName = teamNames.get(code);

      if (!countryName) continue;

      ratings.set(normalizeName(countryName), elo);
    }

    return ratings;
  } catch (error) {
    console.error("Elo ratings unavailable:", error);
    return new Map();
  }
}

async function getEloRatings(): Promise<Map<string, number>> {
  if (!eloCache) {
    eloCache = loadEloRatings();
  }

  const ratings = await eloCache;

  // Retry on the next request if the download failed.
  if (ratings.size === 0) {
    eloCache = null;
  }

  return ratings;
}

function hashName(name: string): number {
  let hash = 0;

  for (const char of name) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }

  return hash;
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

async function generateStats(name: string) {
  const normalized = normalizeName(name);
  const ratings = await getEloRatings();
  const elo = ratings.get(normalized);

  // Small deterministic fallback for custom nations
  // or teams not included in the Elo database.
  if (elo === undefined) {
    const hash = hashName(normalized);
    const base = 55 + (hash % 7);

    return {
      attack: clamp(base + ((hash % 5) - 2)),
      defense: clamp(base + (((Math.floor(hash / 7)) % 5) - 2)),
      form: 70,
    };
  }

  // Convert Elo into a 0-100 strength estimate.
  const strength = clamp(
    25 + ((elo - 1000) / 1200) * 72
  );

  const hash = hashName(normalized);

  // Attack and defense remain close to overall strength.
  // Small differences prevent every team having identical stats.
  const attackDifference = (hash % 5) - 2;
  const defenseDifference = (Math.floor(hash / 7) % 5) - 2;

  return {
    attack: clamp(strength + attackDifference),
    defense: clamp(strength + defenseDifference),
    form: 70,
  };
}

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
      nt.filter((t) => tt.has(t)).length >=
        Math.ceil(nt.length * 0.6);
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

  if (clean.length > 100) {
    throw new Error("Place name is too long.");
  }

  // Generate ratings using public Elo data.
  const stats = await generateStats(clean);

  const info: z.infer<typeof schema> = {
    name: clean,
    short:
      clean.replace(/[^a-zA-Z]/g, "").slice(0, 3).toUpperCase() || "NAT",
    iso2: null,
    ...stats,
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

  return {
    name: info.name.slice(0, 60),
    short: info.short,
    flag_url: flag,
    attack: clamp(info.attack),
    defense: clamp(info.defense),
    form: clamp(info.form),
  };
}
