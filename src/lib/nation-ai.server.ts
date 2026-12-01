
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

const statsSchema = z.object({
  attack: z.number().min(0).max(100),
  defense: z.number().min(0).max(100),
  form: z.number().min(0).max(100),
});

async function generateStats(name: string) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error(
      "Missing GEMINI_API_KEY. Add your Gemini API key to your server secrets."
    );
  }

  const prompt = `
You are a football national-team ratings analyst.

Generate realistic ratings for the senior men's national football team of:
${name}

Use your football knowledge to estimate the team's general strength.

Rating rules:
- Attack: attacking quality, goalscoring ability and attacking talent.
- Defense: defensive quality, organization and ability to prevent goals.
- Form: estimated current competitive strength and consistency.
- Every rating must be an integer from 0 to 100.
- Elite international teams should generally receive higher ratings.
- Developing national teams should receive lower ratings.
- Do not give every team similar ratings.
- Keep the three ratings independent.
- Do not confuse similarly named countries.
- If the input is not a real national team, estimate ratings appropriate to the described place.

Return ONLY valid JSON in this exact format:
{
  "attack": 80,
  "defense": 75,
  "form": 78
}
`;

  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2,
          maxOutputTokens: 150,
        },
      }),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();

    if (response.status === 429) {
      throw new Error(
        "Gemini free-tier limit reached. Wait for your quota to reset and try again."
      );
    }

    throw new Error(
      `Gemini API error (${response.status}): ${errorText.slice(0, 400)}`
    );
  }

  const result = await response.json() as {
    candidates?: {
      content?: {
        parts?: { text?: string }[];
      };
    }[];
  };

  const generatedText =
    result.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim();

  if (!generatedText) {
    throw new Error("Gemini returned an empty response.");
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(generatedText);
  } catch {
    throw new Error("Gemini returned invalid JSON. Please try again.");
  }

  const validated = statsSchema.safeParse(parsed);

  if (!validated.success) {
    throw new Error("Gemini returned invalid football ratings.");
  }

  return {
    attack: Math.round(validated.data.attack),
    defense: Math.round(validated.data.defense),
    form: Math.round(validated.data.form),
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

  // Generate football ratings using Gemini.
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
