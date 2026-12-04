// Fills the kitchen constructor's kc_* tables with the starting catalog,
// standards and a draft price version from the spec. Safe to run more than
// once: existing rows are left exactly as the admin panel last saved them,
// and no table outside kc_* is touched (unlike src/db/seed.ts, which wipes
// requests and products and must never be run against production).
//
//   npm run db:seed-kitchen

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";
import {
  SEED_HANDLES,
  SEED_HARDWARE_BRANDS,
  SEED_HARDWARE_ITEMS,
  SEED_MATERIALS,
  SEED_MODULES,
  SEED_PRICE_RULES,
  SEED_SETTINGS,
} from "../lib/kitchen/seed-data";
import { priceRuleRows } from "../lib/kitchen/rule-rows";

async function main() {
  const db = drizzle(neon(process.env.DATABASE_URL!), { schema });

  await db
    .insert(schema.kcMaterials)
    .values(SEED_MATERIALS.map((m, i) => ({ code: m.code, kind: m.kind, name: m.name, hex: m.hex, active: m.active, sortOrder: i })))
    .onConflictDoNothing();

  await db
    .insert(schema.kcModuleTypes)
    .values(
      SEED_MODULES.map((m, i) => ({
        code: m.code,
        group: m.group,
        role: m.role,
        name: m.name,
        description: m.description,
        widthRule: m.width,
        defaultWidth: m.defaultWidth,
        height: m.height,
        depth: m.depth,
        niche: m.niche ?? null,
        compatibleHardware: m.compatibleHardware ?? [],
        approved: m.approved,
        active: m.active,
        sortOrder: i,
      }))
    )
    .onConflictDoNothing();

  await db.insert(schema.kcHardwareBrands).values(SEED_HARDWARE_BRANDS).onConflictDoNothing();
  await db.insert(schema.kcHardwareItems).values(SEED_HARDWARE_ITEMS).onConflictDoNothing();
  await db.insert(schema.kcHandleTypes).values(SEED_HANDLES).onConflictDoNothing();

  await db
    .insert(schema.kcSettings)
    .values(Object.entries(SEED_SETTINGS).map(([key, p]) => ({ key, value: p.value, approved: p.approved })))
    .onConflictDoNothing();

  const existing = await db.select({ id: schema.kcPriceVersions.id }).from(schema.kcPriceVersions).limit(1);
  if (existing.length === 0) {
    const [version] = await db
      .insert(schema.kcPriceVersions)
      .values({ label: SEED_PRICE_RULES.versionLabel, status: "draft" })
      .returning({ id: schema.kcPriceVersions.id });
    await db.insert(schema.kcPricingRules).values(priceRuleRows(version.id, SEED_PRICE_RULES));
    console.log(`Created draft price version ${version.id}`);
  } else {
    console.log("A price version already exists; left as is.");
  }

  console.log("Kitchen constructor tables seeded.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
