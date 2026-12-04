import Link from "next/link";
import { notFound } from "next/navigation";
import { FormSection } from "@/components/admin/form-section";
import { KcAdminNav, KcFormStatus, KcSaveButton } from "@/components/admin/kc-admin-nav";
import { PageHeader } from "@/components/admin/page-header";
import { Elevation } from "@/components/kitchen/drawing";
import { IssuesList, ModulesList } from "@/components/kitchen/summary";
import { requireRole, ROLES } from "@/lib/admin-guard";
import { analyze } from "@/lib/kitchen";
import { setKcProjectStatus } from "@/lib/kitchen/admin-actions";
import { loadAdminProject } from "@/lib/kitchen/admin-projects";
import { formatSum, PROJECT_STATUS_LABELS } from "@/lib/kitchen/labels";
import { loadCatalog, loadCurrentPriceRules, loadSettings } from "@/lib/kitchen/repo";
import { buildScene } from "@/lib/kitchen/scene";
import type { Estimate } from "@/lib/kitchen/types";

export const dynamic = "force-dynamic";

const CONTACTS = { call: "Звонок", telegram: "Telegram", whatsapp: "WhatsApp" } as const;
const tz = { timeZone: "Asia/Tashkent" } as const;

function EstimateTable({ e }: { e: Estimate }) {
  const lines = [...e.furniture, e.countertop, e.apron].filter((l): l is NonNullable<typeof l> => Boolean(l));
  return (
    <div className="text-sm">
      {lines.map((l) => (
        <div key={l.code} className="flex justify-between gap-4 border-b border-navy/5 py-1.5">
          <span className="text-navy/80">
            {l.label}
            {!l.approved && <span className="ml-1 text-xs text-amber-700">не утверждено</span>}
            {l.total == null && l.note && <span className="block text-xs text-amber-700">{l.note}</span>}
          </span>
          <span className="shrink-0 font-semibold text-navy">{l.total != null ? formatSum(l.total) : "—"}</span>
        </div>
      ))}
      <div className="flex justify-between pt-2 font-semibold text-navy">
        <span>Итого ({e.mode === "quick" ? "быстрый" : "точный"} расчёт)</span>
        <span>{formatSum(e.total)}</span>
      </div>
      <p className="mt-1 text-xs text-navy/50">Прайс: {e.priceVersionLabel}</p>
      {e.selfPurchases.length > 0 && <p className="mt-2 text-xs text-navy/60">Приобретается заказчиком: {e.selfPurchases.map((s) => `${s.label} (${s.detail})`).join(", ")}</p>}
    </div>
  );
}

export default async function KcProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ rev?: string; error?: string; saved?: string }> }) {
  await requireRole(ROLES.sales);
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const data = await loadAdminProject(id, sp.rev ? Number(sp.rev) : undefined);
  if (!data) notFound();
  const { project, revisions, revision, cfg, storedEstimate, lead } = data;
  const [catalog, settings, rules] = await Promise.all([loadCatalog(), loadSettings(), loadCurrentPriceRules()]);
  const live = cfg && rules ? analyze(cfg, catalog, settings, rules) : null;
  const scene = cfg && live ? buildScene(cfg, catalog, live.heights, live.materials, live.issues, settings.baseDepth.value ?? 600, settings.wallDepth.value ?? 320) : [];

  return (
    <div>
      <PageHeader title={`Проект ${project.number ?? "(черновик)"}`} description={`${PROJECT_STATUS_LABELS[project.status]} · создан ${project.createdAt.toLocaleString("ru-RU", tz)}`} />
      <KcAdminNav active="/admin/kitchen/projects" />
      <KcFormStatus searchParams={sp} />

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-6">
          <FormSection title={`Версия ${revision.number} · ${revision.authorKind === "client" ? "клиент" : "сотрудник"}`} description={`${revision.reason || "без комментария"} · ${revision.createdAt.toLocaleString("ru-RU", tz)}`}>
            <div className="flex flex-wrap gap-2 text-sm">
              <a href={`/admin/kitchen/projects/${project.id}/pdf?rev=${revision.number}`} target="_blank" className="rounded-full border border-navy/15 px-4 py-2 text-navy hover:bg-navy/5">PDF этой версии</a>
              <Link href={`/kitchen-constructor?staff=${project.id}&rev=${revision.number}`} className="rounded-full bg-navy px-4 py-2 font-semibold text-white hover:bg-navy/90">Изменить в конструкторе</Link>
              {project.requestId && <Link href={`/admin/requests/${project.requestId}`} className="rounded-full border border-navy/15 px-4 py-2 text-navy hover:bg-navy/5">Заявка</Link>}
            </div>
            {cfg && live ? (
              <div className="mt-4 overflow-x-auto rounded-xl border border-navy/10 bg-white p-2">
                <Elevation cfg={cfg} scene={scene} heights={live.heights} issues={live.issues} />
              </div>
            ) : (
              <p className="mt-4 text-sm text-red-700">Не удалось прочитать проект этой версии.</p>
            )}
            {cfg && (
              <p className="mt-2 text-xs text-navy/60">
                Стены {cfg.walls.map((w) => `${w.id} ${w.length}`).join(" / ")} мм · потолок {cfg.ceilingHeight} · кухня {cfg.kitchenHeight}
                {cfg.mezzanineHeight ? ` · антресоли ${cfg.mezzanineHeight}` : ""} · ножки {cfg.legHeight}
              </p>
            )}
          </FormSection>

          <FormSection title="Проверка" description="Замечания, найденные сервером при сохранении этой версии.">
            <IssuesList issues={revision.issues} />
          </FormSection>

          {cfg && (
            <FormSection title="Модули">
              <ModulesList cfg={cfg} catalog={catalog} />
            </FormSection>
          )}
        </div>

        <div className="flex flex-col gap-6">
          <FormSection title="Статус">
            <form action={setKcProjectStatus} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="projectId" value={project.id} />
              <select name="status" defaultValue={project.status} className="input h-10 text-sm">
                {(Object.keys(PROJECT_STATUS_LABELS) as (keyof typeof PROJECT_STATUS_LABELS)[])
                  .filter((s) => s !== "draft")
                  .map((s) => (
                    <option key={s} value={s}>{PROJECT_STATUS_LABELS[s]}</option>
                  ))}
              </select>
              <KcSaveButton label="Сменить" />
            </form>
          </FormSection>

          <FormSection title="Клиент">
            {lead ? (
              <dl className="grid grid-cols-[110px_1fr] gap-y-1 text-sm">
                <dt className="text-navy/50">Имя</dt>
                <dd className="text-navy">{lead.name}</dd>
                <dt className="text-navy/50">Телефон</dt>
                <dd><a className="text-navy underline" href={`tel:${lead.phone.replace(/[^+\d]/g, "")}`}>{lead.phone}</a></dd>
                <dt className="text-navy/50">Связь</dt>
                <dd className="text-navy">{CONTACTS[lead.contactMethod]}</dd>
                {lead.comment && (
                  <>
                    <dt className="text-navy/50">Комментарий</dt>
                    <dd className="whitespace-pre-wrap text-navy">{lead.comment}</dd>
                  </>
                )}
                <dt className="text-navy/50">Согласие</dt>
                <dd className="text-navy/70">{lead.consentAt.toLocaleString("ru-RU", tz)} · {lead.consentVersion}</dd>
              </dl>
            ) : (
              <p className="text-sm text-navy/50">Клиент ещё не отправлял заявку.</p>
            )}
          </FormSection>

          <FormSection title="Расчёт" description={storedEstimate ? "Сохранён в момент отправки, с прайсом той версии." : "Пересчитан по текущему прайсу."}>
            {storedEstimate ? <EstimateTable e={storedEstimate.snapshot} /> : live ? <EstimateTable e={live.estimate} /> : <p className="text-sm text-navy/50">Нет прайса.</p>}
          </FormSection>

          <FormSection title="История версий" description="Версия клиента не меняется: правки сотрудников сохраняются отдельно.">
            <ul className="flex flex-col gap-1 text-sm">
              {[...revisions].reverse().map((r) => (
                <li key={r.id}>
                  <Link href={`/admin/kitchen/projects/${project.id}?rev=${r.number}`} className={`block rounded-lg px-2 py-1 ${r.number === revision.number ? "bg-navy/10" : "hover:bg-navy/5"}`}>
                    <span className="font-semibold text-navy">№{r.number}</span>{" "}
                    <span className="text-navy/70">{r.authorKind === "client" ? "клиент" : (r.authorName ?? "сотрудник")}</span>
                    {r.id === project.clientRevisionId && <span className="ml-1 rounded bg-sky-100 px-1 text-[11px] text-sky-900">отправлена клиентом</span>}
                    <span className="block text-xs text-navy/50">{r.reason} · {r.createdAt.toLocaleString("ru-RU", tz)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </FormSection>
        </div>
      </div>
    </div>
  );
}
