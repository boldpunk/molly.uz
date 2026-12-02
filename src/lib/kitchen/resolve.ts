import type { Catalog, FacadeChoice, KitchenConfig, Material } from "./types";

export interface ResolvedFinish {
  material: Material | null;
  /** "auto": follows the carcass, so changing the carcass changes it too. */
  source: "auto" | "manual" | "inherited";
}

export interface ResolvedMaterials {
  /** One carcass for base, wall, tall and mezzanine units alike (§8). */
  carcass: ResolvedFinish;
  baseFacade: ResolvedFinish;
  wallFacade: ResolvedFinish;
  mezzanineFacade: ResolvedFinish;
  /** Per tall unit id: facade chosen separately; carcass is always the main one. */
  tallFacades: Record<string, ResolvedFinish>;
  countertop: ResolvedFinish;
  /** Always the countertop's material and colour (§4 step 12). */
  apron: ResolvedFinish;
}

/**
 * Applies the finish rules from §8 in one place, so no component decides
 * them on its own: the carcass is shared by every unit, upper (and by
 * default mezzanine) facades follow the carcass decor unless set by hand,
 * and the apron always matches the countertop.
 */
export function resolveMaterials(cfg: KitchenConfig, catalog: Catalog): ResolvedMaterials {
  const byCode = (code: string | null | undefined) =>
    code ? (catalog.materials.find((m) => m.code === code) ?? null) : null;
  const carcass = byCode(cfg.materials.carcass);
  const facade = (choice: FacadeChoice): ResolvedFinish =>
    choice.mode === "auto"
      ? { material: carcass, source: "auto" }
      : { material: byCode(choice.material), source: "manual" };
  const countertop = byCode(cfg.materials.countertop);

  const tallFacades: Record<string, ResolvedFinish> = {};
  for (const m of cfg.modules) {
    if (m.layer === "tall") tallFacades[m.id] = { material: byCode(m.facade), source: "manual" };
  }

  return {
    carcass: { material: carcass, source: "manual" },
    baseFacade: { material: byCode(cfg.materials.baseFacade), source: "manual" },
    wallFacade: facade(cfg.materials.wallFacade),
    mezzanineFacade: facade(cfg.materials.mezzanineFacade),
    tallFacades,
    countertop: { material: countertop, source: "manual" },
    apron: { material: countertop, source: "inherited" },
  };
}
