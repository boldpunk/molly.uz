import Link from "next/link";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { kcAuditLog } from "@/db/schema";
import { PageHeader } from "@/components/admin/page-header";
import { FormSection } from "@/components/admin/form-section";
import { KcAdminNav, KcSaveButton } from "@/components/admin/kc-admin-nav";
import { getCurrentAdmin } from "@/lib/admin-users";
import { requireRole, ROLES } from "@/lib/admin-guard";
import { setKcEnabled } from "@/lib/kitchen/admin-actions";
import { PRICE_RULE_LABELS, SETTING_LABELS } from "@/lib/kitchen/labels";
import { isKcEnabled, loadCatalog, loadCurrentPriceRules, loadSettings } from "@/lib/kitchen/repo";

export const dynamic = "force-dynamic";

export default async function KcOverviewPage() {
  await requireRole([...new Set([...ROLES.catalog, ...ROLES.sales])]);
  const [admin, enabled, catalog, settings, rules, log] = await Promise.all([
    getCurrentAdmin(),
    isKcEnabled(),
    loadCatalog(),
    loadSettings(),
    loadCurrentPriceRules(),
    db.select().from(kcAuditLog).orderBy(desc(kcAuditLog.createdAt)).limit(30),
  ]);

  const pendingSettings = Object.entries(SETTING_LABELS).filter(([k]) => !settings[k as keyof typeof settings].approved);
  const pendingRules = rules
    ? Object.entries(PRICE_RULE_LABELS).filter(([key]) => {
        const [section, name] = key.split(".") as ["linear", "basePricePerMetre"];
        return !(rules[section] as unknown as Record<string, { approved: boolean }>)[name].approved;
      })
    : [];
  const draftModules = catalog.modules.filter((m) => m.active && !m.approved);

  return (
    <div>
      <PageHeader title="Конструктор кухни" description="/kitchen-constructor" />
      <KcAdminNav active="/admin/kitchen" />

      <div className="mt-6 flex max-w-4xl flex-col gap-6">
        <FormSection title={enabled ? "Раздел открыт для клиентов" : "Раздел скрыт от клиентов"} description="Пока раздел скрыт, страница открывается только у вошедших в админку — для проверки.">
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/kitchen-constructor" className="rounded-full border border-navy/15 px-4 py-2 text-sm text-navy hover:bg-navy/5">Открыть конструктор</Link>
            {admin?.role === "administrator" && (
              <form action={setKcEnabled}>
                <input type="hidden" name="enabled" value={enabled ? "0" : "1"} />
                <KcSaveButton label={enabled ? "Скрыть раздел" : "Открыть раздел на сайте"} />
              </form>
            )}
          </div>
        </FormSection>

        <FormSection title="Что ещё не утверждено" description="Раздел 16 ТЗ. Эти значения клиент видит как предварительные или «уточнит менеджер».">
          <ul className="flex flex-col gap-1 text-sm text-navy/80">
            {pendingRules.map(([key, m]) => (
              <li key={key}>Цены: {m.label} {m.ref && <span className="text-navy/40">({m.ref})</span>}</li>
            ))}
            {!rules && <li>Нет ни одной версии прайса.</li>}
            {pendingSettings.map(([key, m]) => (
              <li key={key}>Нормы: {m.label} {m.ref && <span className="text-navy/40">({m.ref})</span>}</li>
            ))}
            {draftModules.length > 0 && <li>Каталог: {draftModules.length} модулей без отметки «утверждено» (§16 в.12)</li>}
            {catalog.appliances.length === 0 && <li>Техника: нет ни одной модели для проверки ниш (§16 в.13)</li>}
          </ul>
        </FormSection>

        <FormSection title="Журнал изменений">
          {log.length === 0 ? (
            <p className="text-sm text-navy/50">Пока пусто.</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {log.map((e) => (
                <li key={e.id} className="text-navy/70">
                  <span className="text-navy/40">{e.createdAt.toLocaleString("ru-RU")}</span> · {e.actor} · {e.entity} {e.entityId !== "*" ? e.entityId.slice(0, 8) : ""} · {e.action}
                </li>
              ))}
            </ul>
          )}
        </FormSection>
      </div>
    </div>
  );
}
