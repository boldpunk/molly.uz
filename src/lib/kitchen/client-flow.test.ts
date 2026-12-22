import { describe, expect, it } from "vitest";
import { analyze } from "./index";
import { AdminInputError, parseWidthRule } from "./admin-parse";
import { ConfigError, parseConfig } from "./parse-config";
import { emptyProject, firstFreeX, reshape } from "./placement";
import { buildScene } from "./scene";
import { SEED_HANDLES, SEED_HARDWARE_BRANDS, SEED_HARDWARE_ITEMS, SEED_MATERIALS, SEED_MODULES, SEED_PRICE_RULES, SEED_SETTINGS, TEST_PROJECT } from "./seed-data";
import type { Catalog, PriceRules } from "./types";

const catalog: Catalog = { modules: SEED_MODULES, materials: SEED_MATERIALS, hardwareBrands: SEED_HARDWARE_BRANDS, hardwareItems: SEED_HARDWARE_ITEMS, appliances: [], handles: SEED_HANDLES };
const rules: PriceRules = { versionId: "v1", ...SEED_PRICE_RULES };

describe("parseConfig (server never trusts the browser)", () => {
  it("accepts the test project unchanged", () => {
    expect(parseConfig(JSON.parse(JSON.stringify(TEST_PROJECT)))).toEqual(TEST_PROJECT);
  });
  it("accepts an empty project", () => {
    expect(() => parseConfig(emptyProject("u_shaped", SEED_SETTINGS))).not.toThrow();
  });
  it.each([
    ["wrong version", { ...TEST_PROJECT, version: 2 }],
    ["fractional size", { ...TEST_PROJECT, ceilingHeight: 2650.5 }],
    ["unknown wall", { ...TEST_PROJECT, modules: [{ ...TEST_PROJECT.modules[0], wall: "D" }] }],
    ["too many modules", { ...TEST_PROJECT, modules: Array.from({ length: 201 }, () => TEST_PROJECT.modules[0]) }],
    ["not an object", "kitchen"],
  ])("rejects %s", (_, raw) => {
    expect(() => parseConfig(raw)).toThrow(ConfigError);
  });
  it("drops unknown fields", () => {
    const parsed = parseConfig({ ...TEST_PROJECT, price: 1, modules: TEST_PROJECT.modules.map((m) => ({ ...m, cost: 5 })) });
    expect(parsed).not.toHaveProperty("price");
    expect(parsed.modules[0]).not.toHaveProperty("cost");
  });
});

describe("placement helpers", () => {
  it("reshape keeps only the walls of the new shape", () => {
    const straight = reshape(structuredClone(TEST_PROJECT), "straight");
    expect(straight.walls.map((w) => w.id)).toEqual(["A"]);
    expect(straight.modules.every((m) => m.wall === "A")).toBe(true);
    expect(straight.openings.some((o) => o.wall === "B")).toBe(false);
  });
  it("first free spot on an empty wall starts at 0", () => {
    const cfg = emptyProject("straight", SEED_SETTINGS);
    const a = analyze(cfg, catalog, SEED_SETTINGS, rules);
    expect(firstFreeX(cfg, catalog, SEED_SETTINGS, a.heights, "A", "base", 600)).toBe(0);
    expect(firstFreeX(cfg, catalog, SEED_SETTINGS, a.heights, "A", "base", 3600)).toBeNull();
  });
});

describe("scene", () => {
  it("marks modules with blocking issues as conflicts and adds a countertop per run", () => {
    const a = analyze(TEST_PROJECT, catalog, SEED_SETTINGS, rules);
    const scene = buildScene(TEST_PROJECT, catalog, a.heights, a.materials, a.issues, 600, 320);
    const errorRefs = new Set(a.issues.filter((i) => i.severity === "error").flatMap((i) => i.refs ?? []));
    for (const b of scene.filter((x) => x.kind === "module")) expect(b.conflict).toBe(errorRefs.has(b.id));
    expect(scene.filter((b) => b.kind === "countertop").length).toBeGreaterThan(0);
    expect(scene.find((b) => b.id === "b-sink")).toBeTruthy();
  });
});

describe("admin width rules", () => {
  it("rejects a range with min above max", () => {
    expect(() => parseWidthRule({ widthMode: "range", min: 900, max: 300, step: 50 }, "x")).toThrow(AdminInputError);
  });
});
