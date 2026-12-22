// Project storage shared by the client actions and the staff actions.
// Server code only; deliberately not a "use server" module, so none of
// these become public endpoints.

import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { kcProjectRevisions, kcProjects } from "@/db/schema";
import { analyze } from "./index";
import { ConfigError, parseConfig } from "./parse-config";
import { loadCatalog, loadCurrentPriceRules, loadSettings } from "./repo";
import type { KitchenConfig } from "./types";

const MAX_BYTES = 200_000;

export function readConfig(raw: unknown): KitchenConfig {
  if (JSON.stringify(raw ?? null).length > MAX_BYTES) throw new ConfigError("Проект слишком большой");
  return parseConfig(raw);
}

/** The browser's analysis is never trusted: the server repeats it (§12). */
export async function serverAnalysis(cfg: KitchenConfig) {
  const [catalog, settings, rules] = await Promise.all([loadCatalog(), loadSettings(), loadCurrentPriceRules()]);
  if (!rules) throw new ConfigError("Прайс ещё не настроен");
  return { analysis: analyze(cfg, catalog, settings, rules), catalog, settings, rules };
}

export async function projectByToken(token: string | null) {
  if (!token || !/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const [p] = await db.select().from(kcProjects).where(eq(kcProjects.accessToken, token)).limit(1);
  return p ?? null;
}

/** Appends a revision; earlier revisions, the client's above all, are never overwritten. */
export async function addRevision(projectId: string, cfg: KitchenConfig, issues: unknown, author: { kind: "client" | "staff"; id?: string; reason?: string }) {
  const [last] = await db.select({ n: kcProjectRevisions.number }).from(kcProjectRevisions).where(eq(kcProjectRevisions.projectId, projectId)).orderBy(desc(kcProjectRevisions.number)).limit(1);
  const [rev] = await db
    .insert(kcProjectRevisions)
    .values({ projectId, number: (last?.n ?? 0) + 1, authorKind: author.kind, authorId: author.id ?? null, reason: author.reason ?? "", config: cfg, issues })
    .returning({ id: kcProjectRevisions.id });
  await db.update(kcProjects).set({ currentRevisionId: rev.id, updatedAt: new Date() }).where(eq(kcProjects.id, projectId));
  return rev.id;
}
