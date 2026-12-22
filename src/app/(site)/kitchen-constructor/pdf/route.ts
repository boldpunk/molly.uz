import { desc, eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db } from "@/db";
import { kcLeads } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/admin-users";
import { renderKitchenPdf } from "@/lib/kitchen/pdf";
import { isKcEnabled, loadCatalog, loadClientProject, loadCurrentPriceRules, loadSettings } from "@/lib/kitchen/repo";

export const dynamic = "force-dynamic";

/** «Скачать PDF»: the client's own latest version, opened by the secret link token. */
export async function GET(req: NextRequest) {
  if (!(await isKcEnabled()) && !(await getCurrentAdmin())) return new Response("Not found", { status: 404 });
  const project = await loadClientProject(req.nextUrl.searchParams.get("p") ?? undefined);
  if (!project) return new Response("Проект не найден", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  const [catalog, settings, rules, [lead]] = await Promise.all([
    loadCatalog(),
    loadSettings(),
    loadCurrentPriceRules(),
    db.select().from(kcLeads).where(eq(kcLeads.projectId, project.id)).orderBy(desc(kcLeads.createdAt)).limit(1),
  ]);
  if (!rules) return new Response("Прайс ещё не настроен", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
  const bytes = await renderKitchenPdf({
    cfg: project.cfg,
    catalog,
    settings,
    rules,
    number: project.number,
    date: new Date(),
    client: lead ? { name: lead.name, phone: lead.phone, contactMethod: lead.contactMethod } : null,
  });
  const file = `molly-home-kitchen-${project.number ?? "draft"}.pdf`;
  return new Response(Buffer.from(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${file}"`,
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex",
    },
  });
}
