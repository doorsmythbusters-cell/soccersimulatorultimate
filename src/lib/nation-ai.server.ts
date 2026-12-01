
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

const ELO_URL = "https://www.eloratings.net/World.tsv";
const TEAMS_URL = "https://www.eloratings.net/en.teams.tsv";

let eloCache: Promise<Map<string, number>> | null = null;

const FLAG_ALIASES: Record<string, string[]> = {
  "adelie land": [
    "Terre Adelie",
    "French Southern and Antarctic Lands",
    "TAAF",
  ],
  "chilean antarctic territory": [
    "Territorio Chileno Antartico",
    "Magallanes y la Antartica Chilena",
  ],
  "argentine antarctic territory": [
    "Argentine Antarctica",
    "Antartida Argentina",
  ],
  "marie byrd land": [
    "Marie Byrd Land",
    "Antarctica",
  ],
  "australian antarctic territory": [
    "Australian Antarctic Territory",
  ],
  "british antarctic territory": [
    "British Antarctic Territory",
  ],
  "ross dependency": [
    "Ross Dependency",
  ],
  "queen maud land": [
    "Dronning Maud Land",
  ],
  "antarctica": [
    "Antarctic flag",
    "Flag of Antarctica",
  ],
};

const normalizeName = (value: string): string =>
  value.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const ALIASES: Record<string, string> = {
  usa: "united states",
  us: "united states",
  america: "united states",
  iran: "ir iran",
  "south korea": "korea republic",
  "republic of korea": "korea republic",
  "north korea": "korea dpr",
  "ivory coast": "cote d ivoire",
  czechia: "czech republic",
  turkiye: "turkey",
  "cape verde": "cabo verde",
  "dr congo": "congo dr",
  drc: "congo dr",
  "democratic republic of the congo": "congo dr",
  "bosnia and herzegovina": "bosnia herzegovina",
  uae: "united arab emirates",
};

async function loadEloRatings(): Promise<Map<string, number>> {
  try {
    const [ratingsResponse, teamsResponse] = await Promise.all([
      fetch(ELO_URL),
      fetch(TEAMS_URL),
    ]);

    if (!ratingsResponse.ok || !teamsResponse.ok) {
      throw new Error("Could not download Elo data.");
    }

    const [ratingsText, teamsText] = await Promise.all([
      ratingsResponse.text(),
      teamsResponse.text(),
    ]);

    const teamNames = new Map<string, string>();

    for (const line of teamsText.split(/\r?\n/)) {
      const fields = line.split("\t").map((v) => v.trim());
      const codeIndex = fields.findIndex((v) => /^[A-Z]{2}$/.test(v));

      if (codeIndex === -1) continue;

      const countryName = fields.find(
        (v, i) => i !== codeIndex && /[a-z]/i.test(v)
      );

      if (countryName) {
        teamNames.set(fields[codeIndex], countryName);
      }
    }

    const ratings = new Map<string, number>();

    for (const line of ratingsText.split(/\r?\n/)) {
      const fields = line.split("\t");
      if (fields.length < 4) continue;

      const code = fields[2]?.trim();
      const elo = Number(fields[3]);
      const countryName = teamNames.get(code);

      if (countryName && Number.isFinite(elo)) {
        ratings.set(normalizeName(countryName), elo);
      }
    }

    return ratings;
  } catch (error) {
    console.error("Elo data unavailable:", error);
    return new Map();
  }
}

async function getEloRatings(): Promise<Map<string, number>> {
  if (!eloCache) eloCache = loadEloRatings();

  const ratings = await eloCache;

  if (ratings.size === 0) eloCache = null;

  return ratings;
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function hashName(name: string): number {
  let hash = 0;

  for (const char of name) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }

  return hash;
}

async function generateStats(name: string) {
  const normalized = normalizeName(name);
  const elo = (await getEloRatings()).get(
    ALIASES[normalized] ?? normalized
  );

  if (elo === undefined) {
    const hash = hashName(normalized);
    const base = 55 + (hash % 7);

    return {
      attack: clamp(base + (hash % 5) - 2),
      defense: clamp(base + (Math.floor(hash / 7) % 5) - 2),
      form: 70,
    };
  }

  const strength = clamp(25 + ((elo - 1000) / 1200) * 72);
  const hash = hashName(normalized);

  return {
    attack: clamp(strength + (hash % 5) - 2),
    defense: clamp(strength + (Math.floor(hash / 7) % 5) - 2),
    form: 70,
  };
}

const GENERIC = new Set([
  "the",
  "of",
  "and",
  "island",
  "islands",
  "flag",
  "republic",
  "svg",
  "png",
]);

function tokens(value: string): string[] {
  return normalizeName(value)
    .split(" ")
    .filter((t) => t.length >= 3 && !GENERIC.has(t));
}

function relevantTo(title: string, names: string[]): boolean {
  const titleTokens = new Set(tokens(title));

  return names.some((name) => {
    const nameTokens = tokens(name);
    if (nameTokens.length === 0) return false;

    const matches = nameTokens.filter(
      (token) => titleTokens.has(token)
    ).length;

    return matches >= Math.ceil(nameTokens.length * 0.6);
  });
}

async function commonsUrl(title: string): Promise<string | null> {
  const clean = title.replace(/^File:/i, "").trim();
  if (!clean) return null;

  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url&iiurlwidth=320&redirects=1&titles=${encodeURIComponent("File:" + clean)}`;

  try {
    const response = await fetch(url);
    if (!response.ok) return null;

    const data = await response.json() as {
      query?: {
        pages?: Record<string, {
          missing?: string;
          imageinfo?: {
            thumburl?: string;
            url?: string;
          }[];
        }>;
      };
    };

    const page = Object.values(data.query?.pages ?? {})[0];

    if (!page || "missing" in page) return null;

    return page.imageinfo?.[0]?.thumburl ??
      page.imageinfo?.[0]?.url ?? null;
  } catch {
    return null;
  }
}

async function commonsSearch(
  query: string,
  names: string[]
): Promise<string | null> {
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&format=json&list=search&srnamespace=6&srlimit=20&srsearch=${encodeURIComponent(query)}`;

  try {
    const response = await fetch(url);
    if (!response.ok) return null;

    const data = await response.json() as {
      query?: {
        search?: { title: string }[];
      };
    };

    const results = (data.query?.search ?? [])
      .map((item) => item.title)
      .filter((title) =>
        /flag|banner|ensign/i.test(title) &&
        !/map|locator|cartograph/i.test(title) &&
        /\.(svg|png|jpe?g)$/i.test(title) &&
        relevantTo(title, names)
      );

    for (const result of results.slice(0, 8)) {
      const image = await commonsUrl(result);
      if (image) return image;
    }

    return null;
  } catch {
    return null;
  }
}

async function openverseSearch(
  query: string,
  names: string[]
): Promise<string | null> {
  const params = new URLSearchParams({
    q: query,
    page_size: "10",
    license: "cc0,pdm",
  });

  try {
    const response = await fetch(
      `https://api.openverse.org/v1/images/?${params.toString()}`,
      {
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!response.ok) return null;

    const data = await response.json() as {
      results?: {
        title?: string;
        url?: string;
        thumbnail?: string;
      }[];
    };

    for (const result of data.results ?? []) {
      const title = result.title ?? "";

      if (!/flag|banner|ensign/i.test(title)) continue;
      if (!relevantTo(title, names)) continue;

      const imageUrl = result.url ?? result.thumbnail;

      if (
        imageUrl &&
        /^https:\/\//i.test(imageUrl) &&
        /\.(svg|png|jpe?g)(\?|$)/i.test(imageUrl)
      ) {
        return imageUrl;
      }
    }

    return null;
  } catch (error) {
    console.error("Openverse search failed:", error);
    return null;
  }
}

async function findFlag(
  name: string,
  ownFlagUrl?: string
): Promise<string | null> {
  if (ownFlagUrl) return ownFlagUrl;

  const normalized = normalizeName(name);
  const aliases = FLAG_ALIASES[normalized] ?? [];
  const exactNames = [name, ...aliases];

  // 1. Exact Wikimedia filenames.
  for (const candidate of exactNames) {
    for (const extension of ["svg", "png", "jpg"]) {
      const image = await commonsUrl(
        `Flag of ${candidate}.${extension}`
      );

      if (image) return image;
    }
  }

  // 2. Wikimedia search.
  for (const candidate of exactNames) {
    const searches = [
      `${candidate} flag`,
      `Flag of ${candidate}`,
      `${candidate} historical flag`,
      `${candidate} regional flag`,
      `${candidate} alternate flag`,
      `${candidate} territorial flag`,
    ];

    for (const query of searches) {
      const image = await commonsSearch(query, [candidate]);
      if (image) return image;
    }
  }

  // 3. Openverse backup search.
  for (const candidate of exactNames) {
    const searches = [
      `Flag of ${candidate}`,
      `${candidate} flag`,
      `${candidate} territorial flag`,
    ];

    for (const query of searches) {
      const image = await openverseSearch(query, [candidate]);
      if (image) return image;
    }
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

  const flag = await findFlag(clean, ownFlagUrl);

  return {
    name: info.name.slice(0, 60),
    short: info.short,
    flag_url: flag ?? "",
    attack: clamp(info.attack),
    defense: clamp(info.defense),
    form: clamp(info.form),
  };
}
