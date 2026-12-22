import type { NextRequest } from "next/server";
import { requireRole, ROLES } from "@/lib/admin-guard";
import { loadAdminProject } from "@/lib/kitchen/admin-projects";
import { renderKitchenPdf } from "@/lib/kitchen/pdf";
import { loadCatalog, loadCurrentPriceRules, loadSettings } from "@/lib/kitchen/repo";

export const dynamic = "force-dynamic";

/** PDF of any revision, for the manager (same content as the client's). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRole(ROLES.sales);
  } catch {
    return new Response("Forbidden", { status: 403 });
  }
  const { id } = await params;
  const rev = Number(req.nextUrl.searchParams.get("rev")) || undefined;
  const data = await loadAdminProject(id, rev);
  const [catalog, settings, rules] = await Promise.all([loadCatalog(), loadSettings(), loadCurrentPriceRules()]);
  if (!data?.cfg || !rules) return new Response("Not found", { status: 404 });
  const bytes = await renderKitchenPdf({
    cfg: data.cfg,
    catalog,
    settings,
    rules,
    number: data.project.number,
    date: data.revision.createdAt,
    client: data.lead ? { name: data.lead.name, phone: data.lead.phone, contactMethod: data.lead.contactMethod } : null,
  });
  return new Response(Buffer.from(bytes), {
    headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="molly-home-kitchen-${data.project.number ?? "draft"}-v${data.revision.number}.pdf"`, "cache-control": "private, no-store" },
  });
}
