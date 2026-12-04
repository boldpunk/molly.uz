"use server";

import { desc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import {
  kcApplianceModels,
  kcAuditLog,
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
import { requireRole, ROLES } from "@/lib/admin-guard";
import {
  AdminInputError,
  intOrNull,
  parseApplianceRow,
  parseMaterialRow,
  parseModuleRow,
  parseNamedRow,
  parsePerWidth,
  parseRows,
  parseRuleValue,
} from "./admin-parse";
import { SETTING_LABELS } from "./labels";
import { ConfigError } from "./parse-config";
import { addRevision, readConfig, serverAnalysis } from "./projects";
import { KC_ENABLED_KEY } from "./repo";


async function audit(entity: string, entityId: string, action: string, actor: string, diff?: unknown) {
  await db.insert(kcAuditLog).values({ entity, entityId, action, actor, diff: diff ?? null });
}

/** Runs a save; a bad field sends the admin back to the form with the reason. */
async function guarded(back: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (err) {
    if (err instanceof AdminInputError) redirect(`${back}?error=${encodeURIComponent(err.message)}`);
    throw err;
  }
  revalidatePath("/kitchen-constructor");
  revalidatePath(back);
  redirect(`${back}?saved=1`);
}

/** An image an admin uploads counts as approved for clients (§2). */
async function mediaIdFor(url: string | null, alt: string): Promise<string | null> {
  if (!url) return null;
  const [found] = await db.select({ id: kcMediaAssets.id }).from(kcMediaAssets).where(eq(kcMediaAssets.url, url)).limit(1);
  if (found) return found.id;
  const [made] = await db.insert(kcMediaAssets).values({ url, kind: "photo", alt, approved: true }).returning({ id: kcMediaAssets.id });
  return made.id;
}

export async function saveKcModules(formData: FormData) {
  const admin = await requireRole(ROLES.catalog);
  await guarded("/admin/kitchen/modules", async () => {
    const rows = parseRows(formData.get("rows")).map(parseModuleRow);
    for (const [i, m] of rows.entries()) {
      const { imageUrl, ...values } = m;
      const imageId = await mediaIdFor(imageUrl, m.name);
      const row = { ...values, imageId, sortOrder: i, updatedAt: new Date() };
      await db.insert(kcModuleTypes).values(row).onConflictDoUpdate({ target: kcModuleTypes.code, set: row });
    }
    await audit("module_types", "*", "save", admin.name, rows.map((r) => r.code));
  });
}

export async function saveKcMaterials(formData: FormData) {
  const admin = await requireRole(ROLES.catalog);
  await guarded("/admin/kitchen/materials", async () => {
    const rows = parseRows(formData.get("rows")).map(parseMaterialRow);
    for (const [i, m] of rows.entries()) {
      const { imageUrl, ...values } = m;
      const imageId = await mediaIdFor(imageUrl, m.name);
      const row = { ...values, imageId, sortOrder: i, updatedAt: new Date() };
      await db.insert(kcMaterials).values(row).onConflictDoUpdate({ target: kcMaterials.code, set: row });
    }
    await audit("materials", "*", "save", admin.name, rows.map((r) => r.code));
  });
}

export async function saveKcHardware(formData: FormData) {
  const admin = await requireRole(ROLES.catalog);
  await guarded("/admin/kitchen/hardware", async () => {
    const brands = parseRows(formData.get("brands")).map((r) => ({ ...parseNamedRow(r, "Бренд"), logoUrl: typeof r.logoUrl === "string" && r.logoUrl ? r.logoUrl : null }));
    const items = parseRows(formData.get("items")).map((r) => ({
      ...parseNamedRow(r, "Механизм"),
      brand: typeof r.brand === "string" ? r.brand : "",
      customerSupplied: r.customerSupplied === true,
    }));
    const handles = parseRows(formData.get("handles")).map((r) => parseNamedRow(r, "Ручка"));
    const appliances = parseRows(formData.get("appliances")).map(parseApplianceRow);
    for (const { logoUrl, ...b } of brands) {
      const row = { ...b, logoId: await mediaIdFor(logoUrl, b.name) };
      await db.insert(kcHardwareBrands).values(row).onConflictDoUpdate({ target: kcHardwareBrands.code, set: row });
    }
    for (const it of items) await db.insert(kcHardwareItems).values(it).onConflictDoUpdate({ target: kcHardwareItems.code, set: it });
    for (const h of handles) await db.insert(kcHandleTypes).values(h).onConflictDoUpdate({ target: kcHandleTypes.code, set: h });
    for (const a of appliances) await db.insert(kcApplianceModels).values(a).onConflictDoUpdate({ target: kcApplianceModels.code, set: a });
    await audit("hardware", "*", "save", admin.name, { brands: brands.length, items: items.length, handles: handles.length, appliances: appliances.length });
  });
}

export async function saveKcSettings(formData: FormData) {
  const admin = await requireRole(ROLES.catalog);
  await guarded("/admin/kitchen/settings", async () => {
    const rows = parseRows(formData.get("rows"));
    for (const r of rows) {
      const key = String(r.key);
      if (!(key in SETTING_LABELS)) throw new AdminInputError(`Неизвестная настройка ${key}.`);
      const value = intOrNull(r.value, SETTING_LABELS[key as keyof typeof SETTING_LABELS].label);
      const approved = r.approved === true && value != null;
      const row = { key, value, approved, updatedBy: admin.name, updatedAt: new Date() };
      await db.insert(kcSettings).values(row).onConflictDoUpdate({ target: kcSettings.key, set: row });
    }
    await audit("settings", "*", "save", admin.name, rows);
  });
}

async function draftOrFail(versionId: string) {
  const [v] = await db.select().from(kcPriceVersions).where(eq(kcPriceVersions.id, versionId)).limit(1);
  if (!v) throw new AdminInputError("Версия прайса не найдена.");
  if (v.status !== "draft") throw new AdminInputError("Опубликованную версию менять нельзя: создайте новый черновик.");
  return v;
}

export async function saveKcPriceDraft(versionId: string, formData: FormData) {
  const admin = await requireRole(ROLES.catalog);
  await guarded("/admin/kitchen/prices", async () => {
    await draftOrFail(versionId);
    const label = String(formData.get("label") ?? "").trim();
    if (label) await db.update(kcPriceVersions).set({ label }).where(eq(kcPriceVersions.id, versionId));

    const upsert = async (key: string, value: unknown, approved: boolean) => {
      const row = { versionId, key, value: value as never, approved };
      await db.insert(kcPricingRules).values(row).onConflictDoUpdate({ target: [kcPricingRules.versionId, kcPricingRules.key], set: { value: row.value, approved } });
    };

    for (const r of parseRows(formData.get("rules"))) {
      const key = String(r.key);
      const value = parseRuleValue(key, r.value);
      await upsert(key, value, r.approved === true && value != null);
    }

    const modules: Record<string, { flat?: number; perWidth?: Record<string, number>; approved: boolean }> = {};
    for (const r of parseRows(formData.get("modules"))) {
      const flat = intOrNull(r.flat, `Цена модуля ${r.code}`);
      const perWidth = parsePerWidth(r.perWidth, `Цены по ширинам ${r.code}`);
      if (flat == null && !perWidth) continue;
      modules[String(r.code)] = { ...(flat != null ? { flat } : {}), ...(perWidth ? { perWidth } : {}), approved: r.approved === true };
    }
    await upsert("modules", modules, true);

    const perCode = (field: "perModule" | "perMetre", name: string) => {
      const out: Record<string, Record<string, number | boolean>> = {};
      for (const r of parseRows(formData.get(name))) {
        const price = intOrNull(r.price, `Цена ${r.code}`);
        if (price != null) out[String(r.code)] = { [field]: price, approved: r.approved === true };
      }
      return out;
    };
    await upsert("hardware", perCode("perModule", "hardware"), true);
    await upsert("handles", perCode("perMetre", "handles"), true);
    await audit("price_version", versionId, "save_draft", admin.name);
  });
}

/** Publishing freezes the version; estimates made with it never change (§7). */
export async function publishKcPriceVersion(versionId: string) {
  const admin = await requireRole(ROLES.catalog);
  await guarded("/admin/kitchen/prices", async () => {
    await draftOrFail(versionId);
    await db.update(kcPriceVersions).set({ status: "archived" }).where(eq(kcPriceVersions.status, "published"));
    await db.update(kcPriceVersions).set({ status: "published", publishedAt: new Date(), publishedBy: admin.name }).where(eq(kcPriceVersions.id, versionId));
    await audit("price_version", versionId, "publish", admin.name);
  });
}

export async function createKcPriceDraft() {
  const admin = await requireRole(ROLES.catalog);
  await guarded("/admin/kitchen/prices", async () => {
    const existingDraft = await db.select({ id: kcPriceVersions.id }).from(kcPriceVersions).where(eq(kcPriceVersions.status, "draft")).limit(1);
    if (existingDraft.length) throw new AdminInputError("Черновик уже есть: отредактируйте его.");
    const [source] = await db.select().from(kcPriceVersions).orderBy(desc(kcPriceVersions.createdAt)).limit(1);
    const [count] = await db.select({ n: sql<number>`count(*)::int` }).from(kcPriceVersions);
    const [draft] = await db.insert(kcPriceVersions).values({ label: `Прайс ${count.n + 1}` }).returning({ id: kcPriceVersions.id });
    if (source) {
      const rules = await db.select().from(kcPricingRules).where(eq(kcPricingRules.versionId, source.id));
      if (rules.length) await db.insert(kcPricingRules).values(rules.map((r) => ({ ...r, versionId: draft.id })));
    }
    await audit("price_version", draft.id, "create_draft", admin.name, { from: source?.id ?? null });
  });
}

export async function setKcEnabled(formData: FormData) {
  const admin = await requireRole(ROLES.admin);
  const enabled = formData.get("enabled") === "1";
  const value = enabled ? "1" : "";
  await db.insert(siteSettings).values({ key: KC_ENABLED_KEY, value }).onConflictDoUpdate({ target: siteSettings.key, set: { value, updatedAt: new Date() } });
  await audit("site", KC_ENABLED_KEY, enabled ? "enable" : "disable", admin.name);
  revalidatePath("/", "layout");
  redirect("/admin/kitchen");
}

const PROJECT_STATUSES = ["new", "in_progress", "measurement", "constructor_review", "price_agreement", "contract", "closed"] as const;

/** Project status per §10. A draft becomes «new» only when the client sends it. */
export async function setKcProjectStatus(formData: FormData) {
  const admin = await requireRole(ROLES.sales);
  const id = String(formData.get("projectId") ?? "");
  const status = String(formData.get("status") ?? "");
  const back = `/admin/kitchen/projects/${id}`;
  await guarded(back, async () => {
    if (!PROJECT_STATUSES.includes(status as (typeof PROJECT_STATUSES)[number])) throw new AdminInputError("Неизвестный статус");
    const [p] = await db.update(kcProjects).set({ status: status as (typeof PROJECT_STATUSES)[number], updatedAt: new Date() }).where(eq(kcProjects.id, id)).returning({ id: kcProjects.id });
    if (!p) throw new AdminInputError("Проект не найден");
    await audit("project", id, `status:${status}`, admin.name);
  });
}

export type StaffSaveResult = { ok: true; revision: number } | { ok: false; error: string };

/**
 * A manager or designer changes a project: always a new staff revision,
 * the client's own version stays as it was (§10).
 */
export async function saveKcStaffRevision(projectId: string, raw: unknown, reason: string): Promise<StaffSaveResult> {
  const admin = await requireRole(ROLES.sales);
  try {
    const why = reason.trim().slice(0, 500);
    if (!why) return { ok: false, error: "Укажите, что изменено." };
    const [project] = await db.select({ id: kcProjects.id }).from(kcProjects).where(eq(kcProjects.id, projectId)).limit(1);
    if (!project) return { ok: false, error: "Проект не найден" };
    const cfg = readConfig(raw);
    const { analysis } = await serverAnalysis(cfg);
    const revisionId = await addRevision(project.id, cfg, analysis.issues, { kind: "staff", id: admin.id, reason: why });
    const [rev] = await db.select({ n: kcProjectRevisions.number }).from(kcProjectRevisions).where(eq(kcProjectRevisions.id, revisionId));
    await audit("project", project.id, `staff_revision:${rev.n}`, admin.name, { reason: why });
    revalidatePath(`/admin/kitchen/projects/${project.id}`);
    return { ok: true, revision: rev.n };
  } catch (err) {
    if (err instanceof ConfigError) return { ok: false, error: err.message };
    console.error("saveKcStaffRevision failed", err);
    return { ok: false, error: "Не удалось сохранить версию." };
  }
}
