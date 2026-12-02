import { describe, expect, it } from "vitest";
import { analyze } from "./index";
import { linearPricePerMetre, perMetre } from "./estimate";
import { validate, widthAllowed } from "./validate";
import { resolveMaterials } from "./resolve";
import {
  SEED_HANDLES,
  SEED_HARDWARE_BRANDS,
  SEED_HARDWARE_ITEMS,
  SEED_MATERIALS,
  SEED_MODULES,
  SEED_PRICE_RULES,
  SEED_SETTINGS,
  TEST_PROJECT,
} from "./seed-data";
import type { Catalog, KitchenConfig, PriceRules } from "./types";

const catalog: Catalog = {
  modules: SEED_MODULES,
  materials: SEED_MATERIALS,
  hardwareBrands: SEED_HARDWARE_BRANDS,
  hardwareItems: SEED_HARDWARE_ITEMS,
  appliances: [],
  handles: SEED_HANDLES,
};
const rules: PriceRules = { versionId: "v1", ...SEED_PRICE_RULES };
const project = (patch: Partial<KitchenConfig> = {}): KitchenConfig => structuredClone({ ...TEST_PROJECT, ...patch });
const codes = (cfg: KitchenConfig) => validate(cfg, catalog, SEED_SETTINGS).issues.map((i) => i.code);

describe("price per running metre (§5)", () => {
  const linear = { ...rules.linear };
  it.each([
    [2700, 3_600_000],
    [2750, 3_720_000],
    [2800, 3_840_000],
    [2850, 3_960_000],
    [2900, 4_080_000],
  ])("%i mm → %i so'm", (h, price) => {
    expect(linearPricePerMetre(h, linear).price).toBe(price);
  });

  it("rounds a partial 50 mm step the way the price version says", () => {
    expect(linearPricePerMetre(2710, linear).price).toBe(3_720_000);
    expect(linearPricePerMetre(2710, { ...linear, rounding: { value: "floor", approved: true } }).price).toBe(3_600_000);
    expect(linearPricePerMetre(2725, { ...linear, rounding: { value: "proportional", approved: true } }).price).toBe(3_660_000);
  });

  it("does not invent a price below 2700 mm until one is approved", () => {
    const r = linearPricePerMetre(2650, linear);
    expect(r.price).toBeNull();
    expect(r.note).toMatch(/не утверждена/);
    const set = linearPricePerMetre(2650, { ...linear, belowBasePricePerMetre: { value: 3_600_000, approved: true } });
    expect(set.price).toBe(3_600_000);
  });

  it("marks unapproved rounding as preliminary", () => {
    expect(linearPricePerMetre(2750, linear).approved).toBe(false);
    expect(linearPricePerMetre(2700, linear).approved).toBe(true);
  });

  it("keeps money in whole so'm", () => {
    expect(perMetre(2550, 3_600_000)).toBe(9_180_000);
    expect(perMetre(1, 3_600_000)).toBe(3_600);
    expect(Number.isInteger(perMetre(333, 1_000_001))).toBe(true);
  });
});

describe("test project from §6", () => {
  const result = analyze(project(), catalog, SEED_SETTINGS, rules);

  it("reports the wall A conflict with the shortage in mm", () => {
    const overflow = result.issues.find((i) => i.code === "wall_overflow" && i.wall === "A");
    // 450 boiler zone + 600 tall + 600 + 600 + 600 + 200 = 3050 on a 3000 mm wall.
    expect(overflow?.shortage).toBe(50);
    expect(overflow?.severity).toBe("error");
  });

  it("reports that wall B runs past the wall end once the sink is centred on the window", () => {
    // Sink 1100–1900, dishwasher 1900–2500, drawers 2500–3100 on a 3000 mm wall.
    const issue = result.issues.find((i) => i.code === "module_outside_wall" && i.wall === "B");
    expect(issue?.refs).toEqual(["b-drawers"]);
    expect(issue?.shortage).toBe(100);
  });

  it("computes the heights from §6", () => {
    expect(result.heights.carcass).toBe(710);
    expect(result.heights.lower).toBe(860);
    expect(result.heights.worktop).toBe(898);
    expect(950 - result.heights.worktop).toBe(52);
    expect(result.issues.some((i) => i.code === "worktop_above_sill")).toBe(false);
  });

  it("never confirms boiler safety on its own", () => {
    expect(result.issues.filter((i) => i.severity === "specialist").map((i) => i.code)).toEqual(
      expect.arrayContaining(["boiler_specialist_check", "boiler_clearance_unknown", "appliance_model_unknown"])
    );
    expect(result.confirmable).toBe(false);
  });

  it("asks for the tall unit's facade separately", () => {
    expect(result.issues.find((i) => i.code === "tall_facade_missing")?.refs).toEqual(["a-tall"]);
  });

  it("applies the finish rules (§8)", () => {
    const m = result.materials;
    expect(m.wallFacade.material?.code).toBe("ud-cashmere");
    expect(m.wallFacade.source).toBe("auto");
    expect(m.mezzanineFacade.material?.code).toBe("f-walnut-latte");
    expect(m.apron.material?.code).toBe("ct-light-stone");
  });

  it("gives no linear price at 2650 mm until §16 q.8 is answered", () => {
    expect(result.estimate.furniture[0].total).toBeNull();
    expect(result.estimate.complete).toBe(false);
    expect(result.estimate.preliminary).toBe(true);
  });

  it("lists appliances, sink and tap as self-purchases and never prices them", () => {
    const labels = result.estimate.selfPurchases.map((s) => s.label);
    expect(labels).toEqual(expect.arrayContaining(["Варочная панель", "Вытяжка", "Духовой шкаф", "Микроволновая печь", "Посудомоечная машина", "Мойка", "Смеситель"]));
    const priced = [...result.estimate.furniture, result.estimate.countertop, result.estimate.apron].map((l) => l?.label ?? "");
    expect(priced.some((l) => /Мойка|Смеситель|Варочная|Духов/.test(l))).toBe(false);
  });

  it("prices the apron as its own line", () => {
    expect(result.estimate.apron?.total).toBe(1_200_000);
    expect(result.estimate.countertop?.total).toBeNull();
  });
});

describe("quick and exact are never added together (§3)", () => {
  const priced: PriceRules = {
    ...rules,
    linear: { ...rules.linear, belowBasePricePerMetre: { value: 3_600_000, approved: true }, appliesToTall: { value: true, approved: true }, appliesToMezzanine: { value: true, approved: true }, appliesToCorner: { value: true, approved: true } },
    countertop: { pieceLength: { value: 3000, approved: true }, piecePrice: { value: 1_200_000, approved: true } },
    modules: { "base-drawers-3": { flat: 2_000_000, approved: true } },
  };

  it("quick mode uses only the running-metre line", () => {
    const e = analyze(project({ mode: "quick" }), catalog, SEED_SETTINGS, priced).estimate;
    expect(e.furniture.map((l) => l.code)).toEqual(["linear"]);
    // A: 3000 − 450 boiler; B: 3000 → 5.55 m × 3 600 000.
    expect(e.furniture[0].total).toBe(19_980_000);
    // Countertop 5550 − 560 shared corner = 4990 mm → 2 pieces.
    expect(e.countertop?.quantity).toBe(2);
    expect(e.total).toBe(19_980_000 + 2_400_000 + 1_200_000);
  });

  it("exact mode never contains the running-metre line", () => {
    const e = analyze(project({ mode: "exact" }), catalog, SEED_SETTINGS, priced).estimate;
    expect(e.furniture.some((l) => l.code === "linear")).toBe(false);
    expect(e.furniture.filter((l) => l.total != null).map((l) => l.total)).toEqual([2_000_000, 2_000_000]);
    expect(e.complete).toBe(false);
  });
});

describe("module rules", () => {
  it("sink and dish-drainer modules accept only 600/700/800/900", () => {
    const sink = SEED_MODULES.find((m) => m.code === "base-sink")!;
    expect([600, 700, 800, 900].every((w) => widthAllowed(sink.width, w))).toBe(true);
    expect(widthAllowed(sink.width, 750)).toBe(false);
    const cfg = project();
    cfg.modules.find((m) => m.id === "b-sink")!.width = 750;
    expect(codes(cfg)).toContain("module_width");
  });

  it("blocks furniture in the boiler zone", () => {
    const cfg = project();
    cfg.modules.find((m) => m.id === "a-tall")!.x = 300;
    expect(codes(cfg)).toContain("boiler_zone_conflict");
  });

  it("blocks overlapping modules and shows by how much", () => {
    const cfg = project();
    cfg.modules.find((m) => m.id === "a-doors")!.x = 1500;
    const issue = validate(cfg, catalog, SEED_SETTINGS).issues.find((i) => i.code === "modules_overlap");
    expect(issue?.shortage).toBe(150);
  });

  it("blocks wall cabinets over the window", () => {
    const cfg = project();
    cfg.modules.push({ id: "b-wall", code: "wall-door-2", wall: "B", layer: "wall", x: 1100, width: 600, height: null });
    expect(codes(cfg)).toContain("window_conflict");
  });

  it("keeps the main wall row at 800 mm", () => {
    const cfg = project();
    cfg.modules.push({ id: "a-wall", code: "wall-door-2", wall: "A", layer: "wall", x: 1050, width: 600, height: 900 });
    expect(codes(cfg)).toContain("wall_row_height");
  });

  it("needs 830 mm under the countertop with a dishwasher", () => {
    expect(codes(project({ legHeight: 100 }))).toContain("lower_height_dishwasher");
    expect(codes(project({ legHeight: 120 }))).not.toContain("lower_height_dishwasher");
  });

  it("flags the countertop above the window sill", () => {
    expect(codes(project({ legHeight: 250 }))).toContain("worktop_above_sill");
  });

  it("does not let modules from two walls collide in the corner", () => {
    const cfg = project();
    cfg.modules.push({ id: "b-corner", code: "base-door-2", wall: "B", layer: "base", x: 0, width: 600, height: null });
    cfg.modules.find((m) => m.id === "a-bottle")!.x = 2800;
    expect(codes(cfg)).toContain("corner_missing");
  });

  it("reserves the adjacent wall for a corner module", () => {
    const cfg = project();
    cfg.modules.push({ id: "b-corner", code: "corner-blind", wall: "B", layer: "base", x: 0, width: 1000, height: null });
    cfg.modules.push({ id: "a-last", code: "base-shelves", wall: "A", layer: "base", x: 2600, width: 400, height: null });
    cfg.modules = cfg.modules.filter((m) => !["a-bottle", "a-hob"].includes(m.id));
    const issue = validate(cfg, catalog, SEED_SETTINGS).issues.find((i) => i.code === "corner_conflict");
    // Corner owned by wall B takes 560 depth + 50 filler from the end of wall A.
    expect(issue?.shortage).toBe(400);
  });

  it("rejects a mechanism that does not fit the corner module", () => {
    const cfg = project();
    cfg.modules.push({ id: "b-corner", code: "corner-magic", wall: "B", layer: "base", x: 0, width: 1000, height: null, mechanism: "carousel" });
    expect(codes(cfg)).toContain("corner_mechanism");
    expect(codes(cfg)).toContain("module_width_catalog_missing");
  });

  it("keeps a customer-supplied corner mechanism out of the price", () => {
    const own: Catalog = { ...catalog, hardwareItems: SEED_HARDWARE_ITEMS.map((h) => ({ ...h, customerSupplied: true })) };
    const cfg = project({ mode: "exact" });
    cfg.modules.push({ id: "b-corner", code: "corner-magic", wall: "B", layer: "base", x: 0, width: 1000, height: null, mechanism: "magic-corner" });
    const e = analyze(cfg, own, SEED_SETTINGS, rules).estimate;
    expect(e.selfPurchases.some((s) => s.label === "Угловой механизм")).toBe(true);
    expect(e.furniture.some((l) => /Magic Corner/.test(l.label) && /механизм/i.test(l.label))).toBe(false);
  });

  it("refuses colours outside the approved palette", () => {
    const cfg = project();
    cfg.materials.baseFacade = "bordeaux";
    expect(codes(cfg)).toContain("base_facade_missing");
  });

  it("only offers hardware brands from the catalog", () => {
    expect(codes(project({ hardwareBrand: "standard" }))).toContain("hardware_missing");
    expect(codes(project({ hardwareBrand: "blum" }))).not.toContain("hardware_missing");
  });
});

describe("finish inheritance", () => {
  it("upper facades follow a carcass change only while on the automatic rule", () => {
    const cfg = project();
    cfg.materials.carcass = "ud-graphite";
    const m = resolveMaterials(cfg, catalog);
    expect(m.wallFacade.material?.code).toBe("ud-graphite");
    expect(m.mezzanineFacade.material?.code).toBe("f-walnut-latte");
    expect(m.baseFacade.material?.code).toBe("f-walnut-latte");
  });
});

describe("price rules storage", () => {
  it("round-trips through one row per key", async () => {
    const { priceRuleRows, priceRulesFromRows } = await import("./rule-rows");
    const rows = priceRuleRows("v1", SEED_PRICE_RULES);
    expect(rows.find((r) => r.key === "linear.belowBasePricePerMetre")).toMatchObject({ value: null, approved: false });
    expect(priceRulesFromRows("v1", SEED_PRICE_RULES.versionLabel, rows)).toEqual(rules);
  });
});
