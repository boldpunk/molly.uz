import { PageHeader } from "@/components/admin/page-header";
import { KcAdminNav, KcFormStatus, KcSaveButton } from "@/components/admin/kc-admin-nav";
import { KcRowsEditor, type KcColumn } from "@/components/admin/kc-rows-editor";
import { requireRole, ROLES } from "@/lib/admin-guard";
import { saveKcModules } from "@/lib/kitchen/admin-actions";
import { GROUP_LABELS, ROLE_LABELS } from "@/lib/kitchen/labels";
import { loadCatalog } from "@/lib/kitchen/repo";

export const dynamic = "force-dynamic";

const COLUMNS: KcColumn[] = [
  { key: "code", label: "Код", type: "text", createOnly: true, placeholder: "base-drawers-2" },
  { key: "name", label: "Название", type: "text", span: 2 },
  { key: "group", label: "Группа", type: "select", options: Object.entries(GROUP_LABELS).map(([value, label]) => ({ value, label })) },
  { key: "role", label: "Назначение", type: "select", options: Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label })) },
  { key: "imageUrl", label: "Изображение", type: "image", hint: "Без изображения клиент видит схему по размерам" },
  { key: "description", label: "Описание и ограничения", type: "textarea", span: 3 },
  { key: "widthMode", label: "Ширина", type: "select", options: [
    { value: "list", label: "Только из списка" },
    { value: "range", label: "Диапазон с шагом" },
    { value: "catalog", label: "По каталогу производителя" },
  ] },
  { key: "widths", label: "Ширины, мм", type: "text", placeholder: "600, 700, 800, 900", hint: "Для «список» и «каталог»" },
  { key: "min", label: "Мин., мм", type: "number", span: 1 },
  { key: "max", label: "Макс., мм", type: "number", span: 1 },
  { key: "step", label: "Шаг, мм", type: "number", span: 1 },
  { key: "defaultWidth", label: "По умолчанию, мм", type: "number", span: 1 },
  { key: "depth", label: "Глубина, мм", type: "number", span: 1 },
  { key: "height", label: "Высота, мм", type: "number", span: 1, hint: "Пусто — по норме ряда" },
  { key: "compatibleHardware", label: "Совместимые механизмы (коды)", type: "text", span: 2 },
  { key: "approved", label: "Утверждено Molly Home", type: "checkbox", span: 1 },
  { key: "active", label: "Активен", type: "checkbox", span: 1 },
];

export default async function KcModulesPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  await requireRole(ROLES.catalog);
  const [catalog, sp] = await Promise.all([loadCatalog(), searchParams]);
  const rows = catalog.modules.map((m) => ({
    code: m.code,
    name: m.name,
    group: m.group,
    role: m.role,
    imageUrl: m.imageUrl,
    description: m.description,
    widthMode: m.width.mode,
    widths: m.width.mode === "range" ? "" : m.width.widths.join(", "),
    min: m.width.mode === "range" ? m.width.min : null,
    max: m.width.mode === "range" ? m.width.max : null,
    step: m.width.mode === "range" ? m.width.step : null,
    defaultWidth: m.defaultWidth,
    depth: m.depth,
    height: m.height,
    compatibleHardware: (m.compatibleHardware ?? []).join(", "),
    approved: m.approved,
    active: m.active,
  }));

  return (
    <div>
      <PageHeader title="Конструктор кухни: модули" description="Каталог модулей, размеры и ограничения. Код модуля после создания не меняется — ненужный модуль выключите." />
      <KcAdminNav active="/admin/kitchen/modules" />
      <KcFormStatus searchParams={sp} />
      <form action={saveKcModules} className="mt-6 flex max-w-4xl flex-col gap-6">
        <KcRowsEditor
          name="rows"
          columns={COLUMNS}
          initialRows={rows}
          newRow={{ code: "", name: "", group: "base", role: "plain", imageUrl: null, description: "", widthMode: "range", widths: "", min: 150, max: 1200, step: 50, defaultWidth: 600, depth: 560, height: null, compatibleHardware: "", approved: false, active: true }}
          addLabel="Добавить модуль"
        />
        <KcSaveButton />
      </form>
    </div>
  );
}
