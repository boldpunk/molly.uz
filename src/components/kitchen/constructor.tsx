"use client";

import { useEffect, useMemo, useState } from "react";
import { reachGoal } from "@/components/yandex-metrika";
import { analyze } from "@/lib/kitchen";
import { formatSum } from "@/lib/kitchen/labels";
import { emptyProject } from "@/lib/kitchen/placement";
import { saveKcStaffRevision } from "@/lib/kitchen/admin-actions";
import { saveKitchenDraft } from "@/lib/kitchen/project-actions";
import { buildScene } from "@/lib/kitchen/scene";
import type { Catalog, KitchenConfig, PriceRules, ProductionSettings, WallId } from "@/lib/kitchen/types";
import { Elevation, PlanView } from "./drawing";
import { LeadForm } from "./lead-form";
import {
  AppliancesStep,
  BoilerStep,
  CountertopStep,
  HandlesStep,
  HardwareStep,
  MaterialsStep,
  ModulesStep,
  RoomStep,
  ShapeStep,
  WallLayoutExtra,
  type StepProps,
} from "./steps";
import { EstimateView, IssuesList, ModulesList } from "./summary";
import { Segmented, StepTitle } from "./ui";

const DRAFT_KEY = "kc-draft-v1";

const STEPS = [
  "Форма",
  "Помещение",
  "Оборудование",
  "Нижние модули",
  "Верхние модули",
  "Пеналы",
  "Углы",
  "Материалы",
  "Ручки",
  "Фурнитура",
  "Техника",
  "Столешница",
  "Итог",
] as const;

function loadDraft(): { cfg: KitchenConfig; token: string | null } | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (v?.cfg?.version !== 1 || !Array.isArray(v.cfg.walls)) return null;
    return { cfg: v.cfg, token: typeof v.token === "string" ? v.token : null };
  } catch {
    return null;
  }
}

export function KitchenConstructor({
  catalog,
  settings,
  rules,
  initial,
  preview,
  staff,
}: {
  catalog: Catalog;
  settings: ProductionSettings;
  rules: PriceRules;
  initial: { cfg: KitchenConfig; token: string } | null;
  preview: boolean;
  /** A manager editing a sent project: saves a staff revision, never touches the client's draft. */
  staff?: { projectId: string; number: string | null; revision: number } | null;
}) {
  const [cfg, setCfg] = useState<KitchenConfig>(() => initial?.cfg ?? emptyProject("l_shaped", settings));
  const [token, setToken] = useState<string | null>(initial?.token ?? null);
  const [restored, setRestored] = useState(Boolean(initial) || Boolean(staff));
  const [staffNote, setStaffNote] = useState("");
  const [staffSave, setStaffSave] = useState<{ busy: boolean; msg?: string; error?: string }>({ busy: false });
  const [step, setStep] = useState(0);
  const [tab, setTab] = useState<"steps" | "scheme" | "total">("steps");
  const [view, setView] = useState<"elevation" | "plan">("elevation");
  const [focusWall, setFocusWall] = useState<WallId | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [link, setLink] = useState<{ busy: boolean; url?: string; error?: string }>({ busy: false });
  const [sent, setSent] = useState<{ number: string; token: string } | null>(null);

  // A draft kept in this browser wins over an empty project, never over a shared link.
  useEffect(() => {
    if (restored) return;
    const d = loadDraft();
    // localStorage exists only after hydration, so the draft is restored here.
    if (d) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCfg(d.cfg);
      setToken(d.token);
    }
    setRestored(true);
    reachGoal("kitchen_constructor_open");
  }, [restored]);

  useEffect(() => {
    if (!restored || staff) return;
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ cfg, token }));
    } catch {
      // Private mode or full storage: the project still works, it just isn't kept.
    }
  }, [cfg, token, restored, staff]);

  const set: StepProps["set"] = (fn) => {
    setCfg((c) => fn(c));
    setLink((l) => (l.url ? { busy: false } : l));
  };

  const analysis = useMemo(() => analyze(cfg, catalog, settings, rules), [cfg, catalog, settings, rules]);
  const scene = useMemo(
    () => buildScene(cfg, catalog, analysis.heights, analysis.materials, analysis.issues, settings.baseDepth.value ?? 600, settings.wallDepth.value ?? 320),
    [cfg, catalog, analysis, settings],
  );
  const errors = analysis.issues.filter((i) => i.severity === "error").length;
  const props: StepProps = { cfg, set, catalog, settings, heights: analysis.heights, selected, setSelected };

  function pick(id: string) {
    setSelected(id);
    const m = cfg.modules.find((x) => x.id === id);
    if (!m) return;
    const t = catalog.modules.find((x) => x.code === m.code);
    const target = t?.group === "corner" ? 6 : m.layer === "base" ? 3 : m.layer === "tall" ? 5 : 4;
    setStep(target);
    setTab("steps");
  }

  async function getLink() {
    setLink({ busy: true });
    const res = await saveKitchenDraft(cfg, token);
    if (!res.ok) return setLink({ busy: false, error: res.error });
    setToken(res.token);
    const url = `${window.location.origin}/kitchen-constructor?p=${res.token}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard may be blocked; the link is shown either way.
    }
    setLink({ busy: false, url });
    reachGoal("kitchen_constructor_link");
    return res.token;
  }

  async function downloadPdf() {
    const t = sent?.token ?? (await getLink());
    if (t) window.open(`/kitchen-constructor/pdf?p=${t}`, "_blank");
  }

  async function saveStaff() {
    if (!staff) return;
    setStaffSave({ busy: true });
    const res = await saveKcStaffRevision(staff.projectId, cfg, staffNote);
    setStaffSave(res.ok ? { busy: false, msg: `Сохранена версия №${res.revision}.` } : { busy: false, error: res.error });
    if (res.ok) setStaffNote("");
  }

  function reset() {
    if (!window.confirm("Начать новый проект? Текущий черновик в этом браузере будет удалён.")) return;
    setCfg(emptyProject("l_shaped", settings));
    setToken(null);
    setSent(null);
    setSelected(null);
    setStep(0);
  }

  const stepBody = (() => {
    switch (step) {
      case 0:
        return <ShapeStep {...props} />;
      case 1:
        return <RoomStep {...props} />;
      case 2:
        return <BoilerStep {...props} />;
      case 3:
        return <ModulesStep {...props} n={4} title="Нижние модули" intro="Добавьте шкафы нижнего ряда. Мойку удобнее ставить ближе к воде и канализации." groups={["base"]} />;
      case 4:
        return <ModulesStep {...props} n={5} title="Верхние модули" intro="Верхний ряд можно повторить по нижнему или собрать отдельно." groups={["wall", "mezzanine"]} extra={<WallLayoutExtra {...props} />} />;
      case 5:
        return <ModulesStep {...props} n={6} title="Пеналы" intro="Высокие шкафы под холодильник, духовку и хранение." groups={["tall"]} />;
      case 6:
        return <ModulesStep {...props} n={7} title="Угловые модули" intro="Угловой модуль ставится в начало или конец стены, где она встречается с соседней." groups={["corner"]} />;
      case 7:
        return <MaterialsStep {...props} />;
      case 8:
        return <HandlesStep {...props} />;
      case 9:
        return <HardwareStep {...props} />;
      case 10:
        return <AppliancesStep {...props} />;
      case 11:
        return <CountertopStep {...props} />;
      default:
        return (
          <>
            <StepTitle n={13} title="Итог и заявка">
              Проверьте конфликты и расчёт. Специалист Molly Home свяжется с вами, проверит проект и назовёт точную стоимость.
            </StepTitle>
            <IssuesList issues={analysis.issues} onPick={pick} />
            {staff ? (
              <p className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900">Режим сотрудника: изменения сохраняются новой версией проекта, версия клиента остаётся как была.</p>
            ) : sent ? (
              <div className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900">
                <p className="font-semibold">Заявка {sent.number} отправлена.</p>
                <p className="mt-1">Менеджер Molly Home свяжется с вами выбранным способом. Номер проекта пригодится при разговоре.</p>
              </div>
            ) : (
              <LeadForm cfg={cfg} token={token} hasConflicts={errors > 0} onDone={(r) => { setSent(r); setToken(r.token); }} />
            )}
          </>
        );
    }
  })();

  const nav = (
    <div className="flex items-center justify-between gap-2 border-t border-navy/10 pt-3">
      <button type="button" disabled={step === 0} onClick={() => setStep((s) => s - 1)} className="min-h-11 rounded-full px-4 text-sm font-semibold text-navy/70 hover:bg-navy/5 disabled:opacity-30">
        Назад
      </button>
      <span className="text-xs text-navy/40">
        {step + 1} из {STEPS.length}
      </span>
      {step < STEPS.length - 1 ? (
        <button type="button" onClick={() => setStep((s) => s + 1)} className="min-h-11 rounded-full bg-navy px-5 text-sm font-semibold text-white hover:bg-navy/90">
          Далее
        </button>
      ) : (
        <span className="w-20" />
      )}
    </div>
  );

  const scheme = (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented value={view} onChange={setView} options={[{ value: "elevation", label: "Развёртка" }, { value: "plan", label: "План" }]} />
        {view === "elevation" && cfg.walls.length > 1 && (
          <Segmented
            value={focusWall ?? "all"}
            onChange={(v) => setFocusWall(v === "all" ? null : (v as WallId))}
            options={[{ value: "all", label: "Все" }, ...cfg.walls.map((w) => ({ value: w.id as string, label: `Стена ${w.id}` }))]}
          />
        )}
      </div>
      <div className="overflow-x-auto rounded-2xl border border-navy/10 bg-white p-2">
        {view === "elevation" ? (
          <Elevation cfg={cfg} scene={scene} heights={analysis.heights} issues={analysis.issues} selected={selected} onSelect={pick} focusWall={focusWall} />
        ) : (
          <PlanView cfg={cfg} scene={scene} selected={selected} onSelect={pick} />
        )}
      </div>
      <p className="text-xs text-navy/50">
        Схема условная, без мелких деталей. Красным отмечены конфликты, штриховкой — техническая зона. Нажмите на модуль, чтобы изменить его.
      </p>
    </div>
  );

  const total = (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-navy/10 bg-white p-4">
        <h3 className="mb-2 text-sm font-semibold text-navy">Расчёт</h3>
        <EstimateView analysis={analysis} cfg={cfg} set={set} />
      </section>
      <section className="rounded-2xl border border-navy/10 bg-white p-4">
        <h3 className="mb-2 text-sm font-semibold text-navy">
          Проверка проекта {errors > 0 && <span className="ml-1 rounded-full bg-red-600 px-2 py-0.5 text-[11px] text-white">{errors}</span>}
        </h3>
        <IssuesList issues={analysis.issues} onPick={pick} />
      </section>
      <section className="rounded-2xl border border-navy/10 bg-white p-4">
        <h3 className="mb-2 text-sm font-semibold text-navy">Модули</h3>
        <ModulesList cfg={cfg} catalog={catalog} selected={selected} onPick={pick} />
      </section>
      {staff ? (
        <div className="flex flex-col gap-2 rounded-2xl border border-navy/10 bg-white p-4">
          <label className="flex flex-col gap-1 text-xs text-navy/60">
            Что изменено
            <textarea className="input text-sm" rows={2} value={staffNote} onChange={(e) => setStaffNote(e.target.value)} maxLength={500} />
          </label>
          <button type="button" disabled={staffSave.busy || !staffNote.trim()} onClick={saveStaff} className="min-h-11 rounded-full bg-navy px-5 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-50">
            {staffSave.busy ? "Сохраняем…" : "Сохранить новую версию"}
          </button>
          {staffSave.msg && <p className="text-xs text-emerald-700">{staffSave.msg}</p>}
          {staffSave.error && <p className="text-xs text-red-600">{staffSave.error}</p>}
          <a href={`/admin/kitchen/projects/${staff.projectId}`} className="text-center text-xs text-navy/50 underline">Вернуться к проекту</a>
        </div>
      ) : (
      <div className="flex flex-col gap-2">
        {step !== STEPS.length - 1 && !sent && (
          <button type="button" onClick={() => { setStep(STEPS.length - 1); setTab("steps"); }} className="min-h-12 rounded-full bg-navy px-6 text-sm font-semibold text-white hover:bg-navy/90">
            Отправить на просчёт
          </button>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={link.busy} onClick={getLink} className="min-h-11 rounded-full border border-navy/15 px-3 text-sm font-semibold text-navy hover:bg-navy/5 disabled:opacity-50">
            {link.busy ? "Сохраняем…" : "Ссылка на проект"}
          </button>
          <button type="button" disabled={link.busy} onClick={downloadPdf} className="min-h-11 rounded-full border border-navy/15 px-3 text-sm font-semibold text-navy hover:bg-navy/5 disabled:opacity-50">
            Скачать PDF
          </button>
        </div>
        {link.url && (
          <p className="break-all rounded-xl bg-navy/[0.03] p-2 text-xs text-navy/70">
            Ссылка скопирована: <a className="underline" href={link.url}>{link.url}</a>
          </p>
        )}
        {link.error && <p className="text-xs text-red-600">{link.error}</p>}
        <button type="button" onClick={reset} className="text-xs text-navy/40 underline hover:text-navy/70">
          Начать заново
        </button>
      </div>
      )}
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 pb-24 pt-6 lg:px-6">
      {staff && (
        <p className="mb-4 rounded-xl bg-sky-50 p-3 text-sm text-sky-900">
          Правка проекта {staff.number ?? ""} (основа: версия №{staff.revision}). Сохранение создаёт новую версию сотрудника.
        </p>
      )}
      {preview && !staff && (
        <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          Раздел скрыт от клиентов. Вы видите его как администратор; включить можно в админке, раздел «Конструктор кухни».
        </p>
      )}
      <header className="mb-4">
        <h1 className="font-heading text-2xl font-bold text-navy md:text-3xl">Соберите кухню онлайн</h1>
        <p className="mt-1 max-w-2xl text-sm text-navy/60">
          Укажите размеры помещения, расставьте модули и выберите материалы. Конструктор проверит раскладку и покажет предварительную стоимость.
        </p>
      </header>

      {/* Step chips */}
      <nav className="-mx-4 mb-4 overflow-x-auto px-4 lg:mx-0 lg:px-0" aria-label="Шаги конструктора">
        <ol className="flex gap-1.5">
          {STEPS.map((s, i) => (
            <li key={s}>
              <button
                type="button"
                onClick={() => { setStep(i); setTab("steps"); }}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition ${i === step ? "bg-navy text-white" : "bg-navy/5 text-navy/70 hover:bg-navy/10"}`}
              >
                {i + 1}. {s}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      {/* Mobile tabs */}
      <div className="mb-4 lg:hidden">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "steps", label: "Шаги" },
            { value: "scheme", label: errors ? `Схема · ${errors}` : "Схема" },
            { value: "total", label: "Итог" },
          ]}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(320px,380px)_minmax(0,1fr)_minmax(300px,340px)]">
        <section className={`${tab === "steps" ? "flex" : "hidden"} flex-col gap-4 lg:flex`}>
          {stepBody}
          {nav}
        </section>
        <section className={`${tab === "scheme" ? "block" : "hidden"} lg:sticky lg:top-24 lg:block lg:self-start`}>{scheme}</section>
        <aside className={`${tab === "total" ? "block" : "hidden"} lg:block`}>{total}</aside>
      </div>

      {/* Mobile sticky total */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-navy/10 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="min-w-0">
          <p className="text-[11px] text-navy/50">Предварительно</p>
          <p className="truncate font-heading text-lg font-bold text-navy">{formatSum(analysis.estimate.total)}</p>
        </div>
        <button type="button" onClick={() => { setTab("total"); }} className="min-h-11 shrink-0 rounded-full border border-navy/15 px-4 text-sm font-semibold text-navy">
          {errors ? `Конфликты: ${errors}` : "Итог"}
        </button>
      </div>
    </div>
  );
}
