// Reads one project with its revisions for the admin panel. Server only.

import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { adminUsers, kcEstimates, kcLeads, kcProjectRevisions, kcProjects } from "@/db/schema";
import { parseConfig } from "./parse-config";
import type { Estimate, Issue, KitchenConfig } from "./types";

export async function loadAdminProject(id: string, revNumber?: number) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [project] = await db.select().from(kcProjects).where(eq(kcProjects.id, id)).limit(1);
  if (!project) return null;
  const [revisions, leads] = await Promise.all([
    db
      .select({ id: kcProjectRevisions.id, number: kcProjectRevisions.number, authorKind: kcProjectRevisions.authorKind, authorName: adminUsers.name, reason: kcProjectRevisions.reason, createdAt: kcProjectRevisions.createdAt, config: kcProjectRevisions.config, issues: kcProjectRevisions.issues })
      .from(kcProjectRevisions)
      .leftJoin(adminUsers, eq(adminUsers.id, kcProjectRevisions.authorId))
      .where(eq(kcProjectRevisions.projectId, id))
      .orderBy(asc(kcProjectRevisions.number)),
    db.select().from(kcLeads).where(eq(kcLeads.projectId, id)).orderBy(desc(kcLeads.createdAt)),
  ]);
  const rev = (revNumber ? revisions.find((r) => r.number === revNumber) : null) ?? revisions.find((r) => r.id === project.currentRevisionId) ?? revisions.at(-1);
  if (!rev) return null;
  let cfg: KitchenConfig | null = null;
  try {
    cfg = parseConfig(rev.config);
  } catch {
    cfg = null;
  }
  const [stored] = await db.select().from(kcEstimates).where(eq(kcEstimates.revisionId, rev.id)).orderBy(desc(kcEstimates.createdAt)).limit(1);
  return {
    project,
    revisions: revisions.map((r) => ({ id: r.id, number: r.number, authorKind: r.authorKind, authorName: r.authorName, reason: r.reason, createdAt: r.createdAt })),
    revision: { id: rev.id, number: rev.number, authorKind: rev.authorKind, reason: rev.reason, createdAt: rev.createdAt, issues: (rev.issues ?? []) as Issue[] },
    cfg,
    storedEstimate: stored ? { ...stored, snapshot: stored.snapshot as Estimate } : null,
    lead: leads[0] ?? null,
  };
}
