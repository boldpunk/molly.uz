// Reads the constructor's catalog, standards and prices from the database.
// Server code only (it imports the database client).

import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  kcApplianceModels,
  kcHandleTypes,
  kcHardwareBrands,
  kcHardwareItems,
  kcMaterials,
  kcMediaAssets,
  kcModuleTypes,
  kcPriceVersions,
  kcPricingRules,
  kcSettings,
} from "@/db/schema";
import { priceRulesFromRows } from "./rule-rows";
import type { Catalog, ModuleType, PriceRules, ProductionSettings, WidthRule } from "./types";

const SETTING_KEYS: (keyof ProductionSettings)[] = [
  "baseCarcassWithDishwasher",
  "baseCarcassWithoutDishwasher",
  "standardLegs",
  "legAdjustment",
  "minLowerHeightWithDishwasher",
  "wallRowHeight",
  "mezzanineMinHeight",
  "baseDepth",
  "wallDepth",
  "cornerFiller",
  "boilerClearanceSide",
  "boilerClearanceTop",
];

export async function loadCatalog(): Promise<Catalog> {
  const [modules, materials, brands, items, appliances, handles, media] = await Promise.all([
    db.select().from(kcModuleTypes).orderBy(kcModuleTypes.sortOrder),
    db.select().from(kcMaterials).orderBy(kcMaterials.sortOrder),
    db.select().from(kcHardwareBrands),
    db.select().from(kcHardwareItems),
    db.select().from(kcApplianceModels).where(eq(kcApplianceModels.active, true)),
    db.select().from(kcHandleTypes),
    db.select().from(kcMediaAssets).where(eq(kcMediaAssets.approved, true)),
  ]);
  // Only approved images reach clients; anything else falls back to the
  // technical drawing generated from the module's own sizes.
  const image = (id: string | null) => (id ? (media.find((m) => m.id === id)?.url ?? null) : null);

  return {
    modules: modules.map(
      (m): ModuleType => ({
        code: m.code,
        group: m.group,
        name: m.name,
        description: m.description,
        imageUrl: image(m.imageId),
        width: m.widthRule as WidthRule,
        defaultWidth: m.defaultWidth,
        height: m.height,
        depth: m.depth,
        role: m.role as ModuleType["role"],
        compatibleHardware: m.compatibleHardware,
        niche: (m.niche as ModuleType["niche"]) ?? null,
        approved: m.approved,
        active: m.active,
      })
    ),
    materials: materials.map((m) => ({ code: m.code, kind: m.kind, name: m.name, hex: m.hex, imageUrl: image(m.imageId), active: m.active })),
    hardwareBrands: brands.map((b) => ({ code: b.code, name: b.name, active: b.active })),
    hardwareItems: items.map((i) => ({ code: i.code, brand: i.brand, name: i.name, customerSupplied: i.customerSupplied, active: i.active })),
    appliances: appliances.map((a) => ({ code: a.code, category: a.category, name: a.name, width: a.width, height: a.height, depth: a.depth })),
    handles: handles.map((h) => ({ code: h.code, name: h.name, active: h.active })),
  };
}

export async function loadSettings(): Promise<ProductionSettings> {
  const rows = await db.select().from(kcSettings);
  const byKey = new Map(rows.map((r) => [r.key, r]));
  return Object.fromEntries(
    SETTING_KEYS.map((k) => {
      const row = byKey.get(k);
      return [k, { value: (row?.value as number | null) ?? null, approved: row?.approved ?? false }];
    })
  ) as unknown as ProductionSettings;
}

/**
 * The price version new estimates use: the latest published one. While none
 * is published yet, the draft is used and every line it produces is marked
 * as not approved.
 */
export async function loadCurrentPriceRules(): Promise<PriceRules | null> {
  const [published] = await db
    .select()
    .from(kcPriceVersions)
    .where(eq(kcPriceVersions.status, "published"))
    .orderBy(desc(kcPriceVersions.publishedAt))
    .limit(1);
  const version =
    published ??
    (await db.select().from(kcPriceVersions).where(eq(kcPriceVersions.status, "draft")).orderBy(desc(kcPriceVersions.createdAt)).limit(1))[0];
  if (!version) return null;
  return loadPriceRules(version.id, version.label, version.status === "published");
}

export async function loadPriceRules(versionId: string, label: string, published = true): Promise<PriceRules> {
  const rows = await db.select().from(kcPricingRules).where(and(eq(kcPricingRules.versionId, versionId)));
  const rules = priceRulesFromRows(versionId, label, rows);
  if (!published) {
    // A draft price list is never presented as approved.
    for (const section of [rules.linear, rules.countertop, rules.apron] as Record<string, { approved: boolean }>[]) {
      for (const p of Object.values(section)) p.approved = false;
    }
  }
  return rules;
}
