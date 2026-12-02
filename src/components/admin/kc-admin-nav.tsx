import Link from "next/link";

const TABS = [
  { href: "/admin/kitchen", label: "Обзор" },
  { href: "/admin/kitchen/projects", label: "Проекты" },
  { href: "/admin/kitchen/modules", label: "Модули" },
  { href: "/admin/kitchen/materials", label: "Материалы" },
  { href: "/admin/kitchen/hardware", label: "Фурнитура и техника" },
  { href: "/admin/kitchen/settings", label: "Нормы" },
  { href: "/admin/kitchen/prices", label: "Цены" },
];

export function KcAdminNav({ active }: { active: string }) {
  return (
    <nav className="mt-4 flex flex-wrap gap-2">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={`rounded-full px-4 py-1.5 text-sm transition ${t.href === active ? "bg-navy text-white" : "bg-white text-navy/70 ring-1 ring-navy/10 hover:text-navy"}`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function KcFormStatus({ searchParams }: { searchParams: { error?: string; saved?: string } }) {
  if (searchParams.error) return <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{searchParams.error}</p>;
  if (searchParams.saved) return <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">Сохранено.</p>;
  return null;
}

export function KcSaveButton({ label = "Сохранить" }: { label?: string }) {
  return (
    <button type="submit" className="w-fit rounded-full bg-navy px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-navy/90">
      {label}
    </button>
  );
}
