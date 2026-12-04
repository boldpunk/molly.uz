import Link from "next/link";
import { desc, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import { kcEstimates, kcLeads, kcProjects } from "@/db/schema";
import { KcAdminNav } from "@/components/admin/kc-admin-nav";
import { PageHeader } from "@/components/admin/page-header";
import { requireRole, ROLES } from "@/lib/admin-guard";
import { formatSum, PROJECT_STATUS_LABELS } from "@/lib/kitchen/labels";

export const dynamic = "force-dynamic";

type Status = keyof typeof PROJECT_STATUS_LABELS;

export default async function KcProjectsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireRole(ROLES.sales);
  const { status } = await searchParams;
  const active = status && status in PROJECT_STATUS_LABELS ? (status as Status) : null;
  // Drafts are only links a client saved; they are listed only when asked for.
  const projects = await db
    .select()
    .from(kcProjects)
    .where(active ? eq(kcProjects.status, active) : ne(kcProjects.status, "draft"))
    .orderBy(desc(kcProjects.updatedAt))
    .limit(300);
  const ids = projects.map((p) => p.id);
  const revIds = projects.map((p) => p.clientRevisionId).filter((x): x is string => Boolean(x));
  const [leads, estimates] = await Promise.all([
    ids.length ? db.select().from(kcLeads).where(inArray(kcLeads.projectId, ids)).orderBy(desc(kcLeads.createdAt)) : [],
    revIds.length ? db.select({ revisionId: kcEstimates.revisionId, total: kcEstimates.total, complete: kcEstimates.complete }).from(kcEstimates).where(inArray(kcEstimates.revisionId, revIds)) : [],
  ]);
  const leadBy = new Map<string, (typeof leads)[number]>();
  for (const l of leads) if (!leadBy.has(l.projectId)) leadBy.set(l.projectId, l);
  const estBy = new Map(estimates.map((e) => [e.revisionId, e]));

  return (
    <div>
      <PageHeader title="Проекты кухонь" description={`${projects.length} ${active ? `· ${PROJECT_STATUS_LABELS[active]}` : "отправленных"}`} />
      <KcAdminNav active="/admin/kitchen/projects" />
      <div className="mt-4 flex flex-wrap gap-2 text-sm">
        <Link href="/admin/kitchen/projects" className={`rounded-full px-3 py-1 ${!active ? "bg-navy/10 font-semibold text-navy" : "text-navy/60 hover:text-navy"}`}>Все отправленные</Link>
        {(Object.keys(PROJECT_STATUS_LABELS) as Status[]).map((s) => (
          <Link key={s} href={`/admin/kitchen/projects?status=${s}`} className={`rounded-full px-3 py-1 ${active === s ? "bg-navy/10 font-semibold text-navy" : "text-navy/60 hover:text-navy"}`}>
            {PROJECT_STATUS_LABELS[s]}
          </Link>
        ))}
      </div>
      <div className="mt-4 overflow-x-auto rounded-2xl bg-white ring-1 ring-navy/10">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-navy/50">
            <tr>
              <th className="px-4 py-3">Номер</th>
              <th className="px-4 py-3">Клиент</th>
              <th className="px-4 py-3">Статус</th>
              <th className="px-4 py-3 text-right">Предварительно</th>
              <th className="px-4 py-3">Обновлён</th>
            </tr>
          </thead>
          <tbody>
            {projects.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-navy/40">Проектов пока нет.</td>
              </tr>
            )}
            {projects.map((p) => {
              const lead = leadBy.get(p.id);
              const est = p.clientRevisionId ? estBy.get(p.clientRevisionId) : undefined;
              return (
                <tr key={p.id} className="border-t border-navy/5 hover:bg-navy/[0.02]">
                  <td className="px-4 py-3 font-semibold text-navy">
                    <Link href={`/admin/kitchen/projects/${p.id}`} className="hover:underline">{p.number ?? "черновик"}</Link>
                  </td>
                  <td className="px-4 py-3 text-navy/80">{lead ? `${lead.name}, ${lead.phone}` : "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs ${p.status === "constructor_review" ? "bg-amber-100 text-amber-900" : p.status === "new" ? "bg-sky-100 text-sky-900" : "bg-navy/5 text-navy/70"}`}>{PROJECT_STATUS_LABELS[p.status]}</span>
                  </td>
                  <td className="px-4 py-3 text-right text-navy/80">{est ? `${formatSum(Number(est.total))}${est.complete ? "" : " +"}` : "—"}</td>
                  <td className="px-4 py-3 text-navy/50">{p.updatedAt.toLocaleString("ru-RU", { timeZone: "Asia/Tashkent" })}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
