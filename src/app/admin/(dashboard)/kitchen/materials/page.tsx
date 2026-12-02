import { PageHeader } from "@/components/admin/page-header";
import { KcAdminNav, KcFormStatus, KcSaveButton } from "@/components/admin/kc-admin-nav";
import { KcRowsEditor, type KcColumn } from "@/components/admin/kc-rows-editor";
import { requireRole, ROLES } from "@/lib/admin-guard";
import { saveKcMaterials } from "@/lib/kitchen/admin-actions";
import { MATERIAL_KIND_LABELS } from "@/lib/kitchen/labels";
import { loadCatalog } from "@/lib/kitchen/repo";

export const dynamic = "force-dynamic";

const COLUMNS: KcColumn[] = [
  { key: "code", label: "Код", type: "text", createOnly: true },
  { key: "name", label: "Название", type: "text" },
  { key: "kind", label: "Тип", type: "select", createOnly: true, options: Object.entries(MATERIAL_KIND_LABELS).map(([value, label]) => ({ value, label })) },
  { key: "hex", label: "Цвет на схеме", type: "color" },
  { key: "imageUrl", label: "Образец", type: "image" },
  { key: "active", label: "Активен", type: "checkbox", span: 1 },
];

export default async function KcMaterialsPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  await requireRole(ROLES.catalog);
  const [catalog, sp] = await Promise.all([loadCatalog(), searchParams]);
  return (
    <div>
      <PageHeader title="Конструктор кухни: материалы" description="Корпус, фасады и столешницы. Добавляйте только цвета, утверждённые Molly Home." />
      <KcAdminNav active="/admin/kitchen/materials" />
      <KcFormStatus searchParams={sp} />
      <form action={saveKcMaterials} className="mt-6 flex max-w-4xl flex-col gap-6">
        <KcRowsEditor
          name="rows"
          columns={COLUMNS}
          initialRows={catalog.materials.map((m) => ({ ...m }))}
          newRow={{ code: "", name: "", kind: "facade", hex: "#ffffff", imageUrl: null, active: true }}
          addLabel="Добавить материал"
        />
        <KcSaveButton />
      </form>
    </div>
  );
}
