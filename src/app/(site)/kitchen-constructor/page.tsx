import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { KitchenConstructor } from "@/components/kitchen/constructor";
import { ROLES } from "@/lib/admin-guard";
import { getCurrentAdmin } from "@/lib/admin-users";
import { loadAdminProject } from "@/lib/kitchen/admin-projects";
import { isKcEnabled, loadCatalog, loadClientProject, loadCurrentPriceRules, loadSettings } from "@/lib/kitchen/repo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Конструктор кухни онлайн — Molly Home",
  description: "Соберите кухню под размеры вашего помещения: модули, материалы, фурнитура и предварительная стоимость. Отправьте проект на просчёт специалисту Molly Home.",
  alternates: { canonical: "/kitchen-constructor" },
};

export default async function KitchenConstructorPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [enabled, admin, params] = await Promise.all([isKcEnabled(), getCurrentAdmin(), searchParams]);
  if (!enabled && !admin) notFound();

  const token = typeof params.p === "string" ? params.p : undefined;
  // Staff edit a sent project from the admin panel: ?staff=<project id>&rev=<n>.
  const staffId = typeof params.staff === "string" && admin && (ROLES.sales as readonly string[]).includes(admin.role) ? params.staff : null;
  const staffProject = staffId ? await loadAdminProject(staffId, Number(params.rev) || undefined) : null;
  const [catalog, settings, rules, project] = await Promise.all([loadCatalog(), loadSettings(), loadCurrentPriceRules(), loadClientProject(token)]);
  if (!rules) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center text-navy/70">
        Конструктор кухни скоро заработает. А пока оставьте заявку, и мы рассчитаем кухню по вашим размерам.
      </div>
    );
  }
  if (staffProject?.cfg) {
    return (
      <KitchenConstructor
        catalog={catalog}
        settings={settings}
        rules={rules}
        initial={{ cfg: staffProject.cfg, token: staffProject.project.accessToken }}
        preview={!enabled}
        staff={{ projectId: staffProject.project.id, number: staffProject.project.number, revision: staffProject.revision.number }}
      />
    );
  }
  return <KitchenConstructor catalog={catalog} settings={settings} rules={rules} initial={project ? { cfg: project.cfg, token: project.token } : null} preview={!enabled} />;
}
