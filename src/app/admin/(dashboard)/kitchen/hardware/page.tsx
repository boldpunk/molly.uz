import { PageHeader } from "@/components/admin/page-header";
import { FormSection } from "@/components/admin/form-section";
import { KcAdminNav, KcFormStatus, KcSaveButton } from "@/components/admin/kc-admin-nav";
import { KcRowsEditor, type KcColumn } from "@/components/admin/kc-rows-editor";
import { requireRole, ROLES } from "@/lib/admin-guard";
import { saveKcHardware } from "@/lib/kitchen/admin-actions";
import { APPLIANCE_LABELS } from "@/lib/kitchen/labels";
import { loadCatalog } from "@/lib/kitchen/repo";

export const dynamic = "force-dynamic";

const named: KcColumn[] = [
  { key: "code", label: "Код", type: "text", createOnly: true },
  { key: "name", label: "Название", type: "text" },
  { key: "active", label: "Активен", type: "checkbox", span: 1 },
];

export default async function KcHardwarePage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  await requireRole(ROLES.catalog);
  const [catalog, sp] = await Promise.all([loadCatalog(), searchParams]);
  const brandOptions = [{ value: "", label: "Любой" }, ...catalog.hardwareBrands.map((b) => ({ value: b.code, label: b.name }))];
  return (
    <div>
      <PageHeader title="Конструктор кухни: фурнитура и техника" />
      <KcAdminNav active="/admin/kitchen/hardware" />
      <KcFormStatus searchParams={sp} />
      <form action={saveKcHardware} className="mt-6 flex max-w-4xl flex-col gap-6">
        <FormSection title="Бренды фурнитуры" description="По ТЗ разрешены только HIGOLD и BLUM. Логотип (PNG на белом или прозрачном фоне) клиент видит на шаге «Фурнитура»; без него показывается название.">
          <KcRowsEditor name="brands" columns={[...named, { key: "logoUrl", label: "Логотип", type: "image" }]} initialRows={catalog.hardwareBrands.map((b) => ({ ...b, logoUrl: b.logoUrl ?? null }))} newRow={{ code: "", name: "", active: true, logoUrl: null }} addLabel="Добавить бренд" />
        </FormSection>
        <FormSection title="Механизмы" description="Угловые механизмы, корзины, подъёмники. «Покупает заказчик» — показывается на схеме, но не входит в стоимость.">
          <KcRowsEditor
            name="items"
            columns={[...named.slice(0, 2), { key: "brand", label: "Бренд", type: "select", options: brandOptions }, { key: "customerSupplied", label: "Покупает заказчик", type: "checkbox", span: 1 }, named[2]]}
            initialRows={catalog.hardwareItems.map((h) => ({ ...h }))}
            newRow={{ code: "", name: "", brand: "", customerSupplied: false, active: true }}
            addLabel="Добавить механизм"
          />
        </FormSection>
        <FormSection title="Ручки и профили" description="Gola — выбор тестового проекта, не обязательный стандарт.">
          <KcRowsEditor name="handles" columns={named} initialRows={catalog.handles.map((h) => ({ ...h }))} newRow={{ code: "", name: "", active: true }} addLabel="Добавить ручку" />
        </FormSection>
        <FormSection title="Модели техники" description="Габариты для проверки ниш. Техника в стоимость не входит.">
          <KcRowsEditor
            name="appliances"
            columns={[
              ...named.slice(0, 2),
              { key: "category", label: "Категория", type: "select", options: Object.entries(APPLIANCE_LABELS).map(([value, label]) => ({ value, label })) },
              { key: "width", label: "Ширина, мм", type: "number", span: 1 },
              { key: "height", label: "Высота, мм", type: "number", span: 1 },
              { key: "depth", label: "Глубина, мм", type: "number", span: 1 },
              named[2],
            ]}
            initialRows={catalog.appliances.map((a) => ({ ...a, active: true }))}
            newRow={{ code: "", name: "", category: "oven", width: null, height: null, depth: null, active: true }}
            addLabel="Добавить модель"
          />
        </FormSection>
        <KcSaveButton />
      </form>
    </div>
  );
}
