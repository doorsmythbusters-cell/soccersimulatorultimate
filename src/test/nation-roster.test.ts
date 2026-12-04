import { describe, expect, it } from "vitest";
import { NATIONS, type Nation } from "@/lib/nations";
import { uniqueNations } from "@/lib/nation-roster";

const nation = (id: string, name: string, flag = "f"): Nation => ({
  id, name, short: name, flag, color: "", attack: 50, defense: 50, form: 50,
});

describe("unique nation roster", () => {
  it("shows Belarus once when a saved nation duplicates a built-in name and flag", () => {
    const result = uniqueNations([nation("by", "Belarus"), nation("c-copy", "  BELARUS  ")]);
    expect(result.map((n) => n.id)).toEqual(["by"]);
  });

  it("keeps same-name nations whose flags differ", () => {
    expect(uniqueNations([nation("a", "Georgia", "ge"), nation("b", "Georgia", "us-ga")])).toHaveLength(2);
  });

  it("collapses repeated spaces in duplicate names", () => {
    expect(uniqueNations([nation("a", "Saint Helena"), nation("b", "Saint  Helena")])).toHaveLength(1);
  });

  it("removes repeated IDs", () => {
    expect(uniqueNations([nation("by", "Belarus"), nation("by", "Different label")])).toHaveLength(1);
  });

  it("keeps distinct nations with similar names", () => {
    expect(uniqueNations([nation("cg", "Congo"), nation("cd", "DR Congo")]).map((n) => n.id)).toEqual(["cg", "cd"]);
  });

  it("keeps only one entry per name and flag in the actual built-in roster", () => {
    const result = uniqueNations(NATIONS);
    const names = result.map((n) => `${n.name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase()}:::${n.flagUrl || n.flag}`);
    expect(new Set(names).size).toBe(result.length);
    expect(result.find((n) => n.id === "by")?.name).toBe("Belarus");
  });
});