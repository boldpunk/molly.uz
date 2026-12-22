import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { kcPriceVersions, kcPricingRules } from "@/db/schema";
import { PageHeader } from "@/components/admin/page-header";
import { FormSection } from "@/components/admin/form-section";
import { KcAdminNav, KcFormStatus, KcSaveButton } from "@/components/admin/kc-admin-nav";
import { KcRowsEditor } from "@/components/admin/kc-rows-editor";
import { requireRole, ROLES } from "@/lib/admin-guard";
import { createKcPriceDraft, publishKcPriceVersion, saveKcPriceDraft } from "@/lib/kitchen/admin-actions";
import { PRICE_RULE_LABELS, formatSum } from "@/lib/kitchen/labels";
import { loadCatalog } from "@/lib/kitchen/repo";
import { priceRulesFromRows } from "@/lib/kitchen/rule-rows";

export const dynamic = "force-dynamic";

const STATUS = { draft: "Черновик", published: "Действует", archived: "Архив" } as const;

const OPTIONS: Record<string, { value: string; label: string }[]> = {
  rounding: [
    { value: "", label: "Не задано" },
    { value: "ceil", label: "Вверх (неполный шаг = целый)" },
    { value: "floor", label: "Вниз (неполный шаг не считается)" },
    { value: "proportional", label: "Пропорционально" },
  ],
  bool: [
    { value: "", label: "Не решено" },
    { value: "yes", label: "Да" },
    { value: "no", label: "Нет" },
  ],
  apronUnit: [
    { value: "", label: "Не задано" },
    { value: "set", label: "Комплект" },
    { value: "metre", label: "Погонный метр" },
    { value: "sqm", label: "Квадратный метр" },
  ],
};

function toEditorValue(kind: string, v: unknown) {
  if (v == null) return "";
  if (kind === "bool") return v ? "yes" : "no";
  return String(v);
}

export default async function KcPricesPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  await requireRole(ROLES.catalog);
  const [versions, catalog, sp] = await Promise.all([
    db.select().from(kcPriceVersions).orderBy(desc(kcPriceVersions.createdAt)),
    loadCatalog(),
    searchParams,
  ]);
  const draft = versions.find((v) => v.status === "draft");
  const rows = draft ? await db.select().from(kcPricingRules).where(eq(kcPricingRules.versionId, draft.id)) : [];
  const rules = draft ? priceRulesFromRows(draft.id, draft.label, rows) : null;
  const byKey = new Map(rows.map((r) => [r.key, r]));

  return (
    <div>
      <PageHeader title="Конструктор кухни: цены" description="Цены живут в версиях. Опубликованную версию изменить нельзя: старые проекты сохраняют свою стоимость. Клиент видит только продажные цены." />
      <KcAdminNav active="/admin/kitchen/prices" />
      <KcFormStatus searchParams={sp} />

      <div className="mt-6 max-w-4xl overflow-x-auto rounded-2xl border border-navy/10 bg-white">
        <table className="w-full min-w-[34rem] text-sm">
          <thead className="bg-navy/[0.03] text-left text-xs text-navy/65">
            <tr><th className="px-4 py-2">Версия</th><th className="px-4 py-2">Статус</th><th className="px-4 py-2">Опубликована</th></tr>
          </thead>
          <tbody>
            {versions.map((v) => (
              <tr key={v.id} className="border-t border-navy/5">
                <td className="px-4 py-2 font-medium text-navy">{v.label}</td>
                <td className="px-4 py-2">{STATUS[v.status]}</td>
                <td className="px-4 py-2 text-navy/65">{v.publishedAt ? `${v.publishedAt.toLocaleDateString("ru-RU")} · ${v.publishedBy ?? ""}` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!draft && (
        <form action={createKcPriceDraft} className="mt-6">
          <KcSaveButton label="Создать черновик из последней версии" />
        </form>
      )}

      {draft && rules && (
        <>
          <form action={saveKcPriceDraft.bind(null, draft.id)} className="mt-6 flex max-w-4xl flex-col gap-6">
            <FormSection title="Название черновика">
              <input name="label" defaultValue={draft.label} className="input" />
            </FormSection>
            <FormSection title="Правила расчёта" description="Значение без отметки «утверждено» клиент видит с пометкой «предварительно». Пустое — «стоимость уточнит менеджер».">
              <KcRowsEditor
                name="rules"
                titleKey="label"
                columns={[
                  { key: "value", label: "Значение", type: "text", hint: "Пусто — не задано" },
                  { key: "approved", label: "Утверждено", type: "checkbox", span: 1 },
                ]}
                initialRows={Object.entries(PRICE_RULE_LABELS).map(([key, meta]) => ({
                  key,
                  label: `${meta.label}${meta.ref ? ` (${meta.ref})` : ""}`,
                  value: toEditorValue(meta.kind, byKey.get(key)?.value),
                  approved: byKey.get(key)?.approved ?? false,
                }))}
              />
              <p className="text-xs text-navy/65">
                Варианты: округление — {OPTIONS.rounding.slice(1).map((o) => `${o.value} (${o.label})`).join(", ")}; да/нет — yes / no; фартук — set, metre, sqm.
              </p>
            </FormSection>
            <FormSection title="Цены модулей (точный расчёт)" description="Фиксированная цена или цены по ширинам: «600: 2 000 000; 800: 2 400 000». Пусто — «уточнит менеджер».">
              <KcRowsEditor
                name="modules"
                columns={[
                  { key: "flat", label: "Цена, сум", type: "number" },
                  { key: "perWidth", label: "По ширинам", type: "text", span: 3 },
                  { key: "approved", label: "Утверждено", type: "checkbox", span: 1 },
                ]}
                initialRows={catalog.modules.map((m) => {
                  const p = rules.modules[m.code];
                  return {
                    code: m.code,
                    name: m.name,
                    flat: p?.flat ?? null,
                    perWidth: p?.perWidth ? Object.entries(p.perWidth).map(([w, s]) => `${w}: ${s}`).join("; ") : "",
                    approved: p?.approved ?? false,
                  };
                })}
              />
            </FormSection>
            <FormSection title="Фурнитура (за модуль)">
              <KcRowsEditor
                name="hardware"
                columns={[{ key: "price", label: "Цена за модуль, сум", type: "number" }, { key: "approved", label: "Утверждено", type: "checkbox", span: 1 }]}
                initialRows={catalog.hardwareBrands.map((b) => ({ code: b.code, name: b.name, price: rules.hardware[b.code]?.perModule ?? null, approved: rules.hardware[b.code]?.approved ?? false }))}
              />
            </FormSection>
            <FormSection title="Ручки и профили (за погонный метр)">
              <KcRowsEditor
                name="handles"
                columns={[{ key: "price", label: "Цена за п. м, сум", type: "number" }, { key: "approved", label: "Утверждено", type: "checkbox", span: 1 }]}
                initialRows={catalog.handles.map((h) => ({ code: h.code, name: h.name, price: rules.handles[h.code]?.perMetre ?? null, approved: rules.handles[h.code]?.approved ?? false }))}
              />
            </FormSection>
            <KcSaveButton label="Сохранить черновик" />
          </form>
          <form action={publishKcPriceVersion.bind(null, draft.id)} className="mt-4 flex max-w-4xl items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <span className="flex-1">
              Публикация делает черновик действующим прайсом для новых расчётов. Сейчас база: {rules.linear.basePricePerMetre.value != null ? formatSum(rules.linear.basePricePerMetre.value) : "не задана"} за п. м. Сначала сохраните изменения.
            </span>
            <KcSaveButton label="Опубликовать" />
          </form>
        </>
      )}
    </div>
  );
}
