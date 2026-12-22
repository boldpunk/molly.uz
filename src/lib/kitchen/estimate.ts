import { moduleType } from "./heights";
import { cornersOf } from "./validate";
import type {
  Catalog,
  Estimate,
  EstimateLine,
  KitchenConfig,
  Mm,
  Pending,
  PriceRules,
  ProductionSettings,
  SelfPurchase,
  Sum,
  WallId,
} from "./types";

const ASK_MANAGER = "Стоимость уточнит менеджер";
export const SELF_PURCHASE_NOTE = "Приобретается заказчиком самостоятельно";

/** mm × so'm per metre → so'm, rounded half up, integers only. */
export function perMetre(lengthMm: Mm, pricePerMetre: Sum): Sum {
  return Math.floor((lengthMm * pricePerMetre + 500) / 1000);
}

/**
 * Price per running metre for a kitchen height (§5):
 * base + steps × stepPrice, where the number of 50 mm steps above the base
 * height is rounded the way the price version says (§16 q.9). Below the base
 * height the version's own price applies, or none (§16 q.8).
 */
export function linearPricePerMetre(
  height: Mm,
  rules: PriceRules["linear"]
): { price: Sum | null; approved: boolean; note?: string } {
  const base = rules.baseHeight.value;
  const basePrice = rules.basePricePerMetre.value;
  if (base == null || basePrice == null) return { price: null, approved: false, note: ASK_MANAGER };

  if (height < base) {
    const below = rules.belowBasePricePerMetre;
    if (below.value == null) {
      return { price: null, approved: false, note: `Цена для кухни ниже ${base} мм ещё не утверждена. ${ASK_MANAGER}.` };
    }
    return { price: below.value, approved: below.approved && rules.baseHeight.approved };
  }

  const approved = [rules.baseHeight, rules.basePricePerMetre].every((p) => p.approved);
  if (height === base) return { price: basePrice, approved };

  const step = rules.stepHeight.value;
  const stepPrice = rules.stepPrice.value;
  const rounding = rules.rounding.value;
  if (step == null || stepPrice == null || rounding == null || step <= 0) {
    return { price: null, approved: false, note: ASK_MANAGER };
  }
  const extra = height - base;
  let surcharge: Sum;
  if (rounding === "ceil") surcharge = Math.ceil(extra / step) * stepPrice;
  else if (rounding === "floor") surcharge = Math.floor(extra / step) * stepPrice;
  else surcharge = Math.floor((extra * stepPrice + Math.floor(step / 2)) / step);

  return {
    price: basePrice + surcharge,
    approved: approved && [rules.stepHeight, rules.stepPrice, rules.rounding].every((p) => p.approved),
  };
}

/** Free run per wall for the quick estimate: the wall minus technical zones and doors. */
export function defaultRun(cfg: KitchenConfig, wall: WallId): Mm {
  const w = cfg.walls.find((x) => x.id === wall);
  if (!w) return 0;
  const blocked =
    cfg.boilers.filter((b) => b.wall === wall && b.keepFloorClear).reduce((s, b) => s + b.width + 2 * (b.clearanceSide ?? 0), 0) +
    cfg.openings.filter((o) => o.wall === wall && o.kind === "door").reduce((s, o) => s + o.width, 0);
  return Math.max(0, w.length - blocked);
}

function countertopLength(cfg: KitchenConfig, catalog: Catalog, settings: ProductionSettings): Mm {
  if (cfg.mode === "quick") {
    const total = cfg.walls.reduce((s, w) => s + (cfg.quickRuns[w.id] ?? defaultRun(cfg, w.id)), 0);
    // The corner square is shared by two runs: count it once.
    const depth = settings.baseDepth.value ?? 0;
    return Math.max(0, total - cornersOf(cfg).length * depth);
  }
  // Exact: every base-row module carries countertop (tall units don't).
  return cfg.modules
    .filter((m) => m.layer === "base" && moduleType(catalog, m.code)?.role !== "technical")
    .reduce((s, m) => s + m.width, 0);
}

const SELF_PURCHASE_LABELS: Record<string, string> = {
  hob: "Варочная панель",
  oven: "Духовой шкаф",
  microwave: "Микроволновая печь",
  hood: "Вытяжка",
  dishwasher: "Посудомоечная машина",
  fridge: "Холодильник",
  other: "Техника",
};

/** Appliances, sink, tap and customer-supplied corner mechanisms: shown, never priced (§7). */
export function selfPurchases(cfg: KitchenConfig, catalog: Catalog): SelfPurchase[] {
  const out: SelfPurchase[] = [];
  for (const a of cfg.appliances) {
    const model = a.model ? catalog.appliances.find((x) => x.code === a.model) : null;
    out.push({ label: SELF_PURCHASE_LABELS[a.category] ?? "Техника", detail: model ? model.name : "модель уточняется" });
  }
  if (cfg.modules.some((m) => moduleType(catalog, m.code)?.role === "sink")) {
    out.push({ label: "Мойка", detail: "чёрная гранитная" });
    out.push({ label: "Смеситель", detail: "чёрный" });
  }
  for (const m of cfg.modules) {
    if (!m.mechanism) continue;
    const mech = catalog.hardwareItems.find((x) => x.code === m.mechanism);
    if (mech?.customerSupplied) out.push({ label: "Угловой механизм", detail: mech.name });
  }
  return out;
}

function line(code: string, label: string, quantity: number, unit: EstimateLine["unit"], unitPrice: Sum | null, total: Sum | null, approved: boolean, note?: string): EstimateLine {
  return { code, label, quantity, unit, unitPrice, total, approved, note: total == null ? (note ?? ASK_MANAGER) : note };
}

const ok = <T>(p: Pending<T>) => p.value != null;

/**
 * The estimate for the project's chosen mode. Quick and exact are separate
 * branches that never feed each other: switching modes replaces one with the
 * other (§3), and nothing is counted twice.
 */
export function estimate(cfg: KitchenConfig, catalog: Catalog, settings: ProductionSettings, rules: PriceRules): Estimate {
  const furniture = cfg.mode === "quick" ? quickLines(cfg, catalog, rules) : exactLines(cfg, catalog, rules);

  if (!cfg.materials.countertop) return finish(cfg, catalog, rules, furniture, null, null);

  // Countertop: whole pieces only (§4 step 12).
  const length = countertopLength(cfg, catalog, settings);
  const mat = catalog.materials.find((m) => m.code === cfg.materials.countertop);
  const label = `Столешница${mat ? `: ${mat.name}` : ""}, ${cfg.materials.countertopThickness} мм`;
  const { pieceLength, piecePrice } = rules.countertop;
  let countertop: EstimateLine;
  if (ok(pieceLength) && ok(piecePrice) && pieceLength.value! > 0) {
    const pieces = Math.max(1, Math.ceil(length / pieceLength.value!));
    countertop = line("countertop", label, pieces, "piece", piecePrice.value, pieces * piecePrice.value!, pieceLength.approved && piecePrice.approved);
  } else {
    countertop = line("countertop", label, 0, "piece", piecePrice.value, null, false, "Длина заготовки столешницы ещё не утверждена. Стоимость уточнит менеджер");
  }

  // Apron: always the countertop's material, its own line. Only the "set"
  // unit can be priced without measured apron sizes (§16 q.7).
  const { unit, price } = rules.apron;
  const apronLabel = `Фартук${mat ? `: ${mat.name}` : ""}, как столешница`;
  const apron =
    unit.value === "set" && price.value != null
      ? line("apron", apronLabel, 1, "set", price.value, price.value, unit.approved && price.approved)
      : line("apron", apronLabel, 0, "set", price.value, null, false, "Единица расчёта фартука ещё не утверждена. Стоимость уточнит менеджер");

  return finish(cfg, catalog, rules, furniture, countertop, apron);
}

function finish(cfg: KitchenConfig, catalog: Catalog, rules: PriceRules, furniture: EstimateLine[], countertop: EstimateLine | null, apron: EstimateLine | null): Estimate {
  const all = [...furniture, countertop, apron].filter((l): l is EstimateLine => l != null);
  return {
    mode: cfg.mode,
    priceVersionId: rules.versionId,
    priceVersionLabel: rules.versionLabel,
    furniture,
    countertop,
    apron,
    total: all.reduce((s, l) => s + (l.total ?? 0), 0),
    complete: all.every((l) => l.total != null),
    preliminary: all.some((l) => !l.approved),
    selfPurchases: selfPurchases(cfg, catalog),
  };
}

function quickLines(cfg: KitchenConfig, catalog: Catalog, rules: PriceRules): EstimateLine[] {
  const length = cfg.walls.reduce((s, w) => s + (cfg.quickRuns[w.id] ?? defaultRun(cfg, w.id)), 0);
  const { price, approved, note } = linearPricePerMetre(cfg.kitchenHeight, rules.linear);
  const lines = [
    line("linear", `Кухня, высота ${cfg.kitchenHeight} мм, ${(length / 1000).toFixed(2)} п. м`, length / 1000, "metre", price, price == null ? null : perMetre(length, price), approved, note),
  ];

  // §16 q.10: until Molly Home decides, groups the running-metre price may not
  // cover are flagged instead of being silently included or added on top.
  const groups = new Set(cfg.modules.map((m) => moduleType(catalog, m.code)?.group));
  const pending: [string, Pending<boolean>][] = [
    ["пеналы", rules.linear.appliesToTall],
    ["антресоли", rules.linear.appliesToMezzanine],
    ["угловые модули", rules.linear.appliesToCorner],
  ];
  const hasGroup = { пеналы: groups.has("tall"), антресоли: groups.has("mezzanine") || cfg.mezzanineHeight != null, "угловые модули": groups.has("corner") || cfg.walls.length > 1 };
  for (const [name, rule] of pending) {
    if (hasGroup[name as keyof typeof hasGroup] && rule.value == null) {
      lines[0].approved = false;
      lines.push(line(`linear_scope_${name}`, `Учёт: ${name}`, 0, "piece", null, null, false, `Входят ли ${name} в погонную цену, ещё не утверждено. Стоимость уточнит менеджер`));
    }
  }
  return lines;
}

function exactLines(cfg: KitchenConfig, catalog: Catalog, rules: PriceRules): EstimateLine[] {
  const lines: EstimateLine[] = [];
  for (const m of cfg.modules) {
    const type = moduleType(catalog, m.code);
    if (!type || type.role === "technical") continue;
    const price = rules.modules[m.code];
    const unitPrice = price?.perWidth?.[String(m.width)] ?? price?.flat ?? null;
    lines.push(line(`module:${m.id}`, `${type.name}, ${m.width} мм`, 1, "piece", unitPrice, unitPrice, price?.approved ?? false));
    // A mechanism the client buys is listed among self-purchases only.
  }

  const brand = cfg.hardwareBrand ? rules.hardware[cfg.hardwareBrand] : undefined;
  const fronted = cfg.modules.filter((m) => moduleType(catalog, m.code)?.role !== "technical").length;
  if (cfg.hardwareBrand) {
    const name = catalog.hardwareBrands.find((b) => b.code === cfg.hardwareBrand)?.name ?? cfg.hardwareBrand;
    lines.push(line("hardware", `Фурнитура ${name}`, fronted, "piece", brand?.perModule ?? null, brand ? brand.perModule * fronted : null, brand?.approved ?? false));
  }

  if (cfg.handle) {
    const h = rules.handles[cfg.handle];
    const name = catalog.handles.find((x) => x.code === cfg.handle)?.name ?? cfg.handle;
    const length = cfg.modules.filter((m) => m.layer === "base" || m.layer === "tall").reduce((s, m) => s + m.width, 0);
    lines.push(line("handle", name, length / 1000, "metre", h?.perMetre ?? null, h ? perMetre(length, h.perMetre) : null, h?.approved ?? false));
  }
  return lines;
}
