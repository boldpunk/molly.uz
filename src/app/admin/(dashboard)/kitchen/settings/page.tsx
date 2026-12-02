import { PageHeader } from "@/components/admin/page-header";
import { KcAdminNav, KcFormStatus, KcSaveButton } from "@/components/admin/kc-admin-nav";
import { KcRowsEditor } from "@/components/admin/kc-rows-editor";
import { requireRole, ROLES } from "@/lib/admin-guard";
import { saveKcSettings } from "@/lib/kitchen/admin-actions";
import { SETTING_LABELS } from "@/lib/kitchen/labels";
import { loadSettings } from "@/lib/kitchen/repo";

export const dynamic = "force-dynamic";

export default async function KcSettingsPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  await requireRole(ROLES.catalog);
  const [settings, sp] = await Promise.all([loadSettings(), searchParams]);
  const rows = Object.entries(SETTING_LABELS).map(([key, meta]) => {
    const p = settings[key as keyof typeof settings];
    return { key, label: `${meta.label}${meta.ref ? ` (${meta.ref})` : ""}`, value: p.value, approved: p.approved };
  });
  return (
    <div>
      <PageHeader title="Конструктор кухни: производственные нормы" description="Значения без отметки «утверждено» клиент видит как предварительные, пустые — как «проверит специалист»." />
      <KcAdminNav active="/admin/kitchen/settings" />
      <KcFormStatus searchParams={sp} />
      <form action={saveKcSettings} className="mt-6 flex max-w-4xl flex-col gap-6">
        <KcRowsEditor
          name="rows"
          titleKey="label"
          columns={[
            { key: "value", label: "Значение, мм", type: "number", hint: "Пусто — не задано" },
            { key: "approved", label: "Утверждено", type: "checkbox", span: 1 },
          ]}
          initialRows={rows}
        />
        <KcSaveButton />
      </form>
    </div>
  );
}
