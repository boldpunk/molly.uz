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
  kcProjectRevisions,
  kcProjects,
  kcSettings,
  siteSettings,
} from "@/db/schema";
import { priceRulesFromRows } from "./rule-rows";
import { parseConfig } from "./parse-config";
import type { Catalog, KitchenConfig, ModuleType, PriceRules, ProductionSettings, WidthRule } from "./types";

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
    hardwareBrands: brands.map((b) => ({ code: b.code, name: b.name, active: b.active, logoUrl: image(b.logoId) })),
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

export const KC_ENABLED_KEY = "kitchen_constructor_enabled";

/** The section stays hidden from clients until an administrator turns it on. */
export async function isKcEnabled(): Promise<boolean> {
  const [row] = await db.select({ value: siteSettings.value }).from(siteSettings).where(eq(siteSettings.key, KC_ENABLED_KEY)).limit(1);
  return row?.value === "1";
}

/**
 * Opens a project from the client's link. The client always sees their own
 * latest version: staff revisions stay in the admin panel (§10).
 */
export async function loadClientProject(token: string | undefined): Promise<{ id: string; status: string; number: string | null; token: string; cfg: KitchenConfig; revisionId: string } | null> {
  if (!token || !/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const [p] = await db.select().from(kcProjects).where(eq(kcProjects.accessToken, token)).limit(1);
  if (!p) return null;
  const [rev] = await db
    .select()
    .from(kcProjectRevisions)
    .where(and(eq(kcProjectRevisions.projectId, p.id), eq(kcProjectRevisions.authorKind, "client")))
    .orderBy(desc(kcProjectRevisions.number))
    .limit(1);
  if (!rev) return null;
  try {
    return { id: p.id, status: p.status, number: p.number, token: p.accessToken, cfg: parseConfig(rev.config), revisionId: rev.id };
  } catch {
    return null;
  }
}
