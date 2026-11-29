import { describe, expect, it } from "vitest";
import { dockPosition, dockSelection } from "@/lib/dock-gesture";

describe("gliding dock selection", () => {
  it("selects each of the four tabs at its centre", () => {
    expect([50, 150, 250, 350].map((x) => dockSelection(dockPosition(x, 0, 400)))).toEqual([0, 1, 2, 3]);
  });
  it("follows the pointer smoothly between tabs", () => {
    expect(dockPosition(125, 0, 400)).toBe(0.75);
  });
  it("keeps selection within the dock at either edge", () => {
    expect(dockSelection(dockPosition(-100, 0, 400))).toBe(0);
    expect(dockSelection(dockPosition(500, 0, 400))).toBe(3);
  });
});