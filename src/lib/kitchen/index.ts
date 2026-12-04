// One entry point for everything the constructor derives from a project.
// The page, the server actions and the PDF all call this, so the rules live
// in exactly one place (§17).

import { estimate } from "./estimate";
import { resolveMaterials } from "./resolve";
import { hasBlockingIssues, validate } from "./validate";
import type { Catalog, KitchenConfig, PriceRules, ProductionSettings } from "./types";

export function analyze(cfg: KitchenConfig, catalog: Catalog, settings: ProductionSettings, rules: PriceRules) {
  const { issues, heights } = validate(cfg, catalog, settings);
  return {
    issues,
    heights,
    materials: resolveMaterials(cfg, catalog),
    estimate: estimate(cfg, catalog, settings, rules),
    /** A project with errors can still be sent for review, never confirmed as ready. */
    confirmable: !hasBlockingIssues(issues) && !issues.some((i) => i.severity === "specialist"),
  };
}

export type KitchenAnalysis = ReturnType<typeof analyze>;
export * from "./types";
