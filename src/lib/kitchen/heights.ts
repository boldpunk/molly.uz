import type { Catalog, Issue, KitchenConfig, Layer, Mm, PlacedModule, ProductionSettings } from "./types";

export interface Heights {
  hasDishwasher: boolean;
  carcass: Mm;
  /** False when the carcass height rests on an unapproved or missing value. */
  carcassApproved: boolean;
  legs: Mm;
  /** Legs + carcass, without the countertop. */
  lower: Mm;
  worktop: Mm;
  wallBottom: Mm;
  wallTop: Mm;
  wallRow: Mm;
  mezzanineBottom: Mm | null;
  mezzanineTop: Mm | null;
}

export function moduleType(catalog: Catalog, code: string) {
  return catalog.modules.find((m) => m.code === code) ?? null;
}

export function hasDishwasher(cfg: KitchenConfig, catalog: Catalog): boolean {
  return (
    cfg.modules.some((m) => moduleType(catalog, m.code)?.role === "dishwasher") ||
    cfg.appliances.some((a) => a.category === "dishwasher")
  );
}

/**
 * Vertical standards for this project. Missing settings are reported as
 * issues, never silently replaced by a number from the code — except where
 * §16 itself says what to do meanwhile (carcass without a dishwasher: use the
 * dishwasher carcass and have a specialist confirm it).
 */
export function computeHeights(
  cfg: KitchenConfig,
  catalog: Catalog,
  settings: ProductionSettings
): { heights: Heights; issues: Issue[] } {
  const issues: Issue[] = [];
  const dw = hasDishwasher(cfg, catalog);

  let carcass = settings.baseCarcassWithDishwasher.value;
  let carcassApproved = settings.baseCarcassWithDishwasher.approved;
  if (!dw) {
    const without = settings.baseCarcassWithoutDishwasher;
    if (without.value != null) {
      carcass = without.value;
      carcassApproved = without.approved;
    } else {
      carcassApproved = false;
      issues.push({
        code: "carcass_height_unapproved",
        severity: "specialist",
        message:
          "Высота корпуса нижних модулей для кухни без посудомоечной машины ещё не утверждена. На схеме показана высота как с ПММ, специалист подтвердит её.",
      });
    }
  }
  if (carcass == null) {
    issues.push({
      code: "carcass_height_missing",
      severity: "specialist",
      message: "Не задана высота корпуса нижних модулей в настройках конструктора.",
    });
    carcass = 0;
  }

  const legs = cfg.legHeight;
  const lower = legs + carcass;
  const worktop = lower + cfg.materials.countertopThickness;
  const wallRow = settings.wallRowHeight.value ?? 0;
  const wallTop = cfg.kitchenHeight - (cfg.mezzanineHeight ?? 0);
  const wallBottom = wallTop - wallRow;

  return {
    heights: {
      hasDishwasher: dw,
      carcass,
      carcassApproved,
      legs,
      lower,
      worktop,
      wallBottom,
      wallTop,
      wallRow,
      mezzanineBottom: cfg.mezzanineHeight != null ? wallTop : null,
      mezzanineTop: cfg.mezzanineHeight != null ? cfg.kitchenHeight : null,
    },
    issues,
  };
}

/** Vertical span [bottom, top] a module occupies, in mm from the floor. */
export function moduleSpan(m: PlacedModule, h: Heights): [Mm, Mm] {
  return layerSpan(m.layer, h, m.height);
}

export function layerSpan(layer: Layer, h: Heights, override: Mm | null = null): [Mm, Mm] {
  switch (layer) {
    case "base":
      return [0, h.worktop];
    case "wall":
      return [h.wallBottom, override != null ? h.wallBottom + override : h.wallTop];
    case "mezzanine":
      return [h.mezzanineBottom ?? h.wallTop, h.mezzanineTop ?? h.wallTop];
    case "tall":
      return [0, override != null ? override : h.wallTop];
  }
}
