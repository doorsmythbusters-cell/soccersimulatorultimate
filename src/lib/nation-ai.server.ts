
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
const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
const REST_COUNTRIES_API = "https://restcountries.com/v3.1";

let eloCache: Promise<Map<string, number>> | null = null;

const FLAG_ALIASES: Record<string, string[]> = {
  "adelie land": [
    "Terre Adelie",
    "Adelie Land",
    "French Southern and Antarctic Lands",
    "TAAF",
  ],
  "chilean antarctic territory": [
    "Territorio Chileno Antartico",
    "Chilean Antarctic Territory",
    "Magallanes y la Antartica Chilena",
  ],
  "argentine antarctic territory": [
    "Argentine Antarctica",
    "Antartida Argentina",
    "Argentine Antarctic Territory",
  ],
  "marie byrd land": [
    "Marie Byrd Land",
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
    "Queen Maud Land",
  ],
  antarctica: [
    "Flag of Antarctica",
    "Antarctic flag",
  ],
};

const ALIASES: Record<string, string> = {
  usa: "united states",
  us: "united states",
  america: "united states",
  iran: "iran",
  "south korea": "south korea",
  "republic of korea": "south korea",
  "korea republic": "south korea",
  "north korea": "north korea",
  "korea dpr": "north korea",
  "ivory coast": "cote d ivoire",
  czechia: "czech republic",
  turkiye: "turkey",
  "cape verde": "cabo verde",
  "dr congo": "democratic republic of the congo",
  drc: "democratic republic of the congo",
  "congo dr": "democratic republic of the congo",
  "bosnia and herzegovina": "bosnia and herzegovina",
  uae: "united arab emirates",
};

const normalizeName = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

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
  if (!eloCache) {
    eloCache = loadEloRatings();
  }

  const ratings = await eloCache;

  if (ratings.size === 0) {
    eloCache = null;
  }

  return ratings;
}

async function generateStats(name: string) {
  const normalized = normalizeName(name);
  const lookupName = ALIASES[normalized] ?? normalized;
  const elo = (await getEloRatings()).get(lookupName);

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
    defense: clamp(
      strength + (Math.floor(hash / 7) % 5) - 2
    ),
    form: 70,
  };
}

// ------------------------------
// COUNTRY CODE LOOKUP
// ------------------------------

async function findCountryCode(
  name: string
): Promise<string | null> {
  const normalized = normalizeName(name);
  const candidates = [
    name,
    ALIASES[normalized],
    ...(FLAG_ALIASES[normalized] ?? []),
  ].filter(Boolean) as string[];

  for (const candidate of candidates) {
    try {
      const response = await fetch(
        `${REST_COUNTRIES_API}/name/${encodeURIComponent(candidate)}?fullText=true&fields=name,cca2`
      );

      if (!response.ok) continue;

      const countries = await response.json() as {
        name?: {
          common?: string;
          official?: string;
        };
        cca2?: string;
      }[];

      for (const country of countries) {
        const names = [
          country.name?.common,
          country.name?.official,
        ].filter(Boolean) as string[];

        const exactMatch = names.some(
          (value) => normalizeName(value) === normalizeName(candidate)
        );

        if (
          exactMatch &&
          country.cca2 &&
          /^[a-z]{2}$/i.test(country.cca2)
        ) {
          return country.cca2.toLowerCase();
        }
      }
    } catch (error) {
      console.error("Country code lookup failed:", error);
    }
  }

  return null;
}

// ------------------------------
// WIKIMEDIA COMMONS
// ------------------------------

const GENERIC = new Set([
  "the",
  "of",
  "and",
  "island",
  "islands",
  "flag",
  "banner",
  "ensign",
  "svg",
  "png",
  "jpg",
  "jpeg",
  "national",
  "official",
]);

function tokens(value: string): string[] {
  return normalizeName(value)
    .split(" ")
    .filter((token) => token.length >= 2 && !GENERIC.has(token));
}

function flagMatchScore(
  title: string,
  names: string[]
): number {
  const cleanTitle = normalizeName(
    title
      .replace(/^File:/i, "")
      .replace(/\.(svg|png|jpe?g)$/i, "")
  );

  if (
    /map|locator|location|coat of arms|emblem|seal|logo|flag map/.test(
      cleanTitle
    )
  ) {
    return 0;
  }

  const titleTokens = new Set(tokens(cleanTitle));

  let bestScore = 0;

  for (const name of names) {
    const normalized = normalizeName(name);
    if (!normalized) continue;

    const nameTokens = tokens(normalized);
    if (nameTokens.length === 0) continue;

    const matching = nameTokens.filter(
      (token) => titleTokens.has(token)
    ).length;

    const score = matching / nameTokens.length;

    const exactPhrase = cleanTitle.includes(normalized);

    if (exactPhrase) {
      bestScore = Math.max(bestScore, 1);
      continue;
    }

    // Short names need a complete match.
    if (nameTokens.length <= 2 && matching !== nameTokens.length) {
      continue;
    }

    // Longer names must match most of their identifying words.
    if (
      nameTokens.length > 2 &&
      matching < Math.max(2, nameTokens.length - 1)
    ) {
      continue;
    }

    bestScore = Math.max(bestScore, score);
  }

  return bestScore;
}

async function commonsUrl(
  title: string
): Promise<string | null> {
  const clean = title.replace(/^File:/i, "").trim();
  if (!clean) return null;

  const url =
    `${COMMONS_API}?action=query&format=json&prop=imageinfo&iiprop=url&iiurlwidth=640&redirects=1&titles=${encodeURIComponent("File:" + clean)}&origin=*`;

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

    const image =
      page.imageinfo?.[0]?.thumburl ??
      page.imageinfo?.[0]?.url;

    return image && /^https:\/\//i.test(image)
      ? image
      : null;
  } catch {
    return null;
  }
}

async function commonsSearch(
  query: string,
  names: string[]
): Promise<string | null> {
  const url =
    `${COMMONS_API}?action=query&format=json&list=search&srnamespace=6&srlimit=30&srsearch=${encodeURIComponent(query)}&origin=*`;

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
        !/map|locator|cartograph|coat of arms|logo/i.test(title)
      )
      .map((title) => ({
        title,
        score: flagMatchScore(title, names),
      }))
      .filter((item) => item.score >= 0.75)
      .sort((a, b) => b.score - a.score);

    for (const result of results.slice(0, 10)) {
      const image = await commonsUrl(result.title);
      if (image) return image;
    }

    return null;
  } catch (error) {
    console.error("Wikimedia search failed:", error);
    return null;
  }
}

// ------------------------------
// UNIVERSAL FLAG FINDER
// ------------------------------

async function findFlag(
  name: string,
  ownFlagUrl?: string
): Promise<string | null> {
  if (ownFlagUrl) {
    return ownFlagUrl;
  }

  const normalized = normalizeName(name);
  const aliases = FLAG_ALIASES[normalized] ?? [];

  const exactNames = [
    name,
    ...aliases,
  ].filter(
    (value, index, array) =>
      array.findIndex(
        (item) => normalizeName(item) === normalizeName(value)
      ) === index
  );

  // 1. Try exact Wikimedia filenames.
  for (const candidate of exactNames) {
    for (const extension of ["svg", "png", "jpg", "jpeg"]) {
      const image = await commonsUrl(
        `Flag of ${candidate}.${extension}`
      );

      if (image) return image;
    }
  }

  // 2. Try a verified country or territory code.
  const countryCode = await findCountryCode(name);

  if (countryCode) {
    const cdnUrl = `https://flagcdn.com/w640/${countryCode}.png`;

    return cdnUrl;
  }

  // 3. Search Wikimedia using several descriptions.
  for (const candidate of exactNames) {
    const searches = [
      `flag ${candidate}`,
      `"Flag of ${candidate}"`,
      `${candidate} national flag`,
      `${candidate} territorial flag`,
      `${candidate} regional flag`,
      `${candidate} historical flag`,
    ];

    for (const query of searches) {
      const image = await commonsSearch(
        query,
        [candidate]
      );

      if (image) return image;
    }
  }

  // 4. No verified flag found.
  return null;
}

// ------------------------------
// MAIN NATION GENERATOR
// ------------------------------

export async function identifyNation(
  input: string,
  ownFlagUrl?: string
) {
  const clean = input.trim();

  if (!clean) {
    throw new Error("Enter a place name.");
  }

  if (clean.length > 80) {
    throw new Error("Place name is too long.");
  }

  const stats = await generateStats(clean);
  const iso2 = await findCountryCode(clean);

  const info: z.infer<typeof schema> = {
    name: clean,
    short:
      clean.replace(/[^a-zA-Z]/g, "")
        .slice(0, 3)
        .toUpperCase() || "NAT",
    iso2,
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
