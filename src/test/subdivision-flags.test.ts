import { afterEach, describe, expect, it, vi } from "vitest";
import { findFreeNationFlag, identifyNation } from "@/lib/nation-ai.server";
import { isPlaceholderFlag } from "@/lib/nation-free";

const artwork = (title: string) => `https://upload.wikimedia.org/wikipedia/commons/a/ab/${title.replaceAll(" ", "_")}`;

function mockCommons(options: { exact?: string; hits?: string[]; redirect?: string } = {}) {
  const requests: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input));
    requests.push(url.href);
    if (url.hostname === "flagcdn.com") return new Response(null, { status: 404 });
    const titles = (url.searchParams.get("titles") ?? "").split("|").filter(Boolean);
    const pages = Object.fromEntries(titles.map((full, i) => {
      const title = full.replace(/^File:/, "");
      const found = title === options.exact || options.hits?.includes(full);
      return [String(i + 1), found ? { title: full, imageinfo: [{ url: artwork(options.redirect ?? title) }] } : { title: full, missing: "" }];
    }));
    const body = url.searchParams.get("list") === "search"
      ? { query: { search: (options.hits ?? []).map((hit) => ({ title: hit })) } }
      : { query: { pages } };
    return Response.json(body);
  }));
  return requests;
}

afterEach(() => vi.unstubAllGlobals());

describe("subdivision-specific flag resolution", () => {
  it("uses the subdivision's own flag first", async () => {
    mockCommons({ exact: "Flag of Adrar (Algeria).svg" });
    expect((await identifyNation("Adrar (Algeria)")).flag_url).toBe(artwork("Flag of Adrar (Algeria).svg"));
  });

  it("uses an existing fan-made flag when no own official flag is available", async () => {
    mockCommons({ hits: ["File:Fan-made flag of Adrar.svg"] });
    expect((await identifyNation("Adrar (Algeria)")).flag_url).toBe(artwork("Fan-made flag of Adrar.svg"));
  });

  it("prefers conventional regional artwork over fan-made search hits", async () => {
    mockCommons({ hits: ["File:Fan-made flag of Adrar.svg", "File:Flag of Adrar (local).svg"] });
    expect(await findFreeNationFlag("Adrar (Algeria)")).toBe(artwork("Flag of Adrar (local).svg"));
  });

  it("does not use parent flags, photos, maps or symbols from search results", async () => {
    const requests = mockCommons({ hits: ["File:Flag of Algeria.svg", "File:Flag map of Adrar.svg", "File:Adrar flag flying.png", "File:Flag of Adrar.jpg", "File:Emblem of Adrar.svg"] });
    expect(isPlaceholderFlag((await identifyNation("Adrar (Algeria)")).flag_url)).toBe(true);
    expect(requests.some((url) => url === "https://flagcdn.com/w320/dz.png")).toBe(false);
  });

  it("rejects regional filenames redirected to the parent country's flag", async () => {
    mockCommons({ exact: "Flag of Adrar (Algeria).svg", redirect: "Flag of Algeria.svg" });
    const flag = await findFreeNationFlag("Adrar (Algeria)");
    expect(flag).not.toBeNull();
    expect(isPlaceholderFlag(flag ?? "")).toBe(true);
  });

  it("checks many candidate titles in one request", async () => {
    const requests = mockCommons({ exact: "Flag of Adrar (Algeria).svg" });
    await identifyNation("Adrar (Algeria)");
    const lookups = requests.filter((u) => new URL(u).searchParams.has("titles"));
    expect(lookups.length).toBeLessThanOrEqual(2);
  });

  it("returns a replacement for old saved parent flags after exhausting fan-made searches", async () => {
    const requests = mockCommons();
    const flag = await findFreeNationFlag("Adrar (Algeria)");
    expect(isPlaceholderFlag(flag ?? "")).toBe(true);
    expect(requests.some((url) => new URL(url).searchParams.get("srsearch") === '"Adrar" fan-made flag')).toBe(true);
  });
});