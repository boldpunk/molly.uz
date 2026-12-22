"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Close } from "@/components/icons/ui";
import type { Heights } from "@/lib/kitchen/heights";
import { APPLIANCE_LABELS } from "@/lib/kitchen/labels";
import { centreOnWindow, defaultWidth, firstFreeX, layerFor, mirrorBaseToWall, newId, reshape, widestGap, widthChoices } from "@/lib/kitchen/placement";
import { describeWidthRule } from "@/lib/kitchen/validate";
import type {
  ApplianceCategory,
  Catalog,
  KitchenConfig,
  Layer,
  Material,
  ModuleGroup,
  ModuleType,
  Opening,
  PlacedModule,
  ProductionSettings,
  UtilityKind,
  WallId,
} from "@/lib/kitchen/types";
import { ModuleThumb, RoomIcon, ShapeThumb, Swatch } from "./thumbs";
import { ChoiceCard, InfoRow, MmField, Segmented, SmallButton, StepTitle, Tile } from "./ui";

export interface StepProps {
  cfg: KitchenConfig;
  set: (fn: (c: KitchenConfig) => KitchenConfig) => void;
  catalog: Catalog;
  settings: ProductionSettings;
  heights: Heights;
  selected: string | null;
  setSelected: (id: string | null) => void;
  /** Opens another step (by index), e.g. «добавить модуль под мойку». */
  goTo?: (step: number) => void;
}

// --- Step 1: shape ---------------------------------------------------------

export function ShapeStep({ cfg, set }: StepProps) {
  const shapes = [
    { value: "straight" as const, title: "Прямая", description: "Одна стена" },
    { value: "l_shaped" as const, title: "Угловая (Г-образная)", description: "Две стены и угол" },
    { value: "u_shaped" as const, title: "П-образная", description: "Три стены и два угла" },
  ];
  return (
    <>
      <StepTitle n={1} title="Форма кухни">Выберите, вдоль скольких стен будет стоять мебель.</StepTitle>
      <div className="grid gap-3">
        {shapes.map((s) => (
          <ChoiceCard key={s.value} visual={<ShapeThumb shape={s.value} />} title={s.title} description={s.description} selected={cfg.shape === s.value} onClick={() => set((c) => reshape(c, s.value))} />
        ))}
      </div>
    </>
  );
}

// --- Step 2: room ------------------------------------------------------------

const UTILITY_LABELS: Record<UtilityKind, string> = { water: "Вода", sewer: "Канализация", socket: "Розетки", gas: "Газ", vent: "Вентиляция", other: "Другое" };

export function RoomStep({ cfg, set }: StepProps) {
  const [wall, setWall] = useState<WallId>(cfg.walls[0]?.id ?? "A");
  const len = cfg.walls.find((w) => w.id === wall)?.length ?? 3000;
  const openings = cfg.openings.filter((o) => o.wall === wall);
  const utilities = cfg.utilities.filter((u) => u.wall === wall);
  const updOpening = (id: string, patch: Partial<Opening>) => set((c) => ({ ...c, openings: c.openings.map((o) => (o.id === id ? { ...o, ...patch } : o)) }));

  return (
    <>
      <StepTitle n={2} title="Помещение">Размеры стен в миллиметрах. Окна, двери и коммуникации сразу появляются на схеме.</StepTitle>
      <div className="grid grid-cols-2 gap-3">
        {cfg.walls.map((w) => (
          <MmField key={w.id} label={`Стена ${w.id}`} value={w.length} min={600} max={12000} onChange={(v) => set((c) => ({ ...c, walls: c.walls.map((x) => (x.id === w.id ? { ...x, length: v ?? 600 } : x)) }))} />
        ))}
        <MmField label="Высота потолка" value={cfg.ceilingHeight} min={2000} max={4500} onChange={(v) => set((c) => ({ ...c, ceilingHeight: v ?? 2000, kitchenHeight: Math.min(c.kitchenHeight, v ?? 2000) }))} />
        <MmField label="Высота кухни" value={cfg.kitchenHeight} min={1800} max={cfg.ceilingHeight} hint="Верх мебели, обычно до потолка" onChange={(v) => set((c) => ({ ...c, kitchenHeight: v ?? 1800 }))} />
      </div>

      <div className="mt-6">
        <Segmented value={wall} onChange={setWall} options={cfg.walls.map((w) => ({ value: w.id, label: `Стена ${w.id}` }))} />
      </div>

      <div className="mt-4 grid gap-3">
        {openings.map((o) => (
          <div key={o.id} className="rounded-2xl border border-navy/10 bg-white p-3">
            <div className="mb-2 flex items-center gap-3">
              <RoomIcon kind={o.kind} />
              <span className="flex-1 text-sm font-semibold text-navy">{o.kind === "window" ? "Окно" : "Дверь"}</span>
              <SmallButton tone="danger" onClick={() => set((c) => ({ ...c, openings: c.openings.filter((x) => x.id !== o.id) }))}>Удалить</SmallButton>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <MmField label="От левого края стены" value={o.x} max={len} onChange={(v) => updOpening(o.id, { x: v ?? 0 })} />
              <MmField label="Ширина" value={o.width} min={300} max={len} onChange={(v) => updOpening(o.id, { width: v ?? 300 })} />
              {o.kind === "window" && <MmField label="Подоконник от пола" value={o.sillHeight} max={2000} onChange={(v) => updOpening(o.id, { sillHeight: v ?? 0 })} />}
              <MmField label="Высота" value={o.height} min={300} max={3000} onChange={(v) => updOpening(o.id, { height: v ?? 300 })} />
            </div>
            <div className="mt-3">
              <p className="mb-1 text-xs text-navy/70">Открывается</p>
              <Segmented
                value={o.opens}
                onChange={(v) => updOpening(o.id, { opens: v })}
                options={[
                  { value: "inward", label: "Внутрь" },
                  { value: "outward", label: "Наружу" },
                  { value: "sliding", label: "Раздвижное" },
                  { value: "none", label: "Глухое" },
                  { value: "unknown", label: "Не знаю" },
                ]}
              />
            </div>
            {o.kind === "window" && (
              <SmallButton onClick={() => updOpening(o.id, { x: Math.round((len - o.width) / 2) })}>Поставить по центру стены</SmallButton>
            )}
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <SmallButton onClick={() => set((c) => ({ ...c, openings: [...c.openings, { id: newId("win"), kind: "window", wall, x: Math.max(0, Math.round((len - 1200) / 2)), width: 1200, sillHeight: 900, height: 1400, opens: "unknown" }] }))}>+ Окно</SmallButton>
          <SmallButton onClick={() => set((c) => ({ ...c, openings: [...c.openings, { id: newId("door"), kind: "door", wall, x: 0, width: 800, sillHeight: 0, height: 2100, opens: "unknown" }] }))}>+ Дверь</SmallButton>
        </div>
      </div>

      <h3 className="mt-6 text-sm font-semibold text-navy">Коммуникации на стене {wall}</h3>
      <div className="mt-2 grid gap-2">
        {utilities.map((u) => (
          <div key={u.id} className="flex items-end gap-2 rounded-2xl border border-navy/10 bg-white p-3">
            <RoomIcon kind={u.kind === "sewer" ? "water" : u.kind === "other" ? "socket" : u.kind} />
            <div className="grid flex-1 grid-cols-2 gap-2">
              <MmField label={`${UTILITY_LABELS[u.kind]}: от края`} value={u.x} max={len} onChange={(v) => set((c) => ({ ...c, utilities: c.utilities.map((x) => (x.id === u.id ? { ...x, x: v ?? 0 } : x)) }))} />
              <MmField label="От пола" value={u.z} max={3000} onChange={(v) => set((c) => ({ ...c, utilities: c.utilities.map((x) => (x.id === u.id ? { ...x, z: v ?? 0 } : x)) }))} />
            </div>
            <SmallButton tone="danger" onClick={() => set((c) => ({ ...c, utilities: c.utilities.filter((x) => x.id !== u.id) }))}>×</SmallButton>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {(Object.keys(UTILITY_LABELS) as UtilityKind[]).map((k) => (
            <SmallButton key={k} onClick={() => set((c) => ({ ...c, utilities: [...c.utilities, { id: newId("u"), kind: k, wall, x: Math.round(len / 2), z: k === "socket" ? 1100 : 500 }] }))}>+ {UTILITY_LABELS[k]}</SmallButton>
          ))}
        </div>
      </div>
    </>
  );
}

// --- Step 3: boiler / technical equipment ------------------------------------

export function BoilerStep({ cfg, set }: StepProps) {
  const b = cfg.boilers[0];
  const upd = (patch: Partial<NonNullable<typeof b>>) => set((c) => ({ ...c, boilers: c.boilers.map((x, i) => (i === 0 ? { ...x, ...patch } : x)) }));
  return (
    <>
      <StepTitle n={3} title="Котёл, бойлер или другое оборудование">Есть ли на кухне оборудование, вокруг которого нужно оставить место?</StepTitle>
      <div className="grid gap-3">
        <ChoiceCard visual={<RoomIcon kind="boiler" className="h-16 w-16" />} title="Да, есть" selected={!!b} onClick={() => !b && set((c) => ({ ...c, boilers: [{ id: newId("boiler"), kind: "boiler", model: "", wall: c.walls[0].id, x: 0, width: 450, height: 800, depth: 300, mountHeight: 1700, clearanceSide: null, clearanceTop: null, keepFloorClear: true, notes: "" }] }))} />
        <ChoiceCard visual={<ShapeThumb shape={cfg.shape} className="h-16 w-16" />} title="Нет" selected={!b} onClick={() => set((c) => ({ ...c, boilers: [] }))} />
      </div>
      {b && (
        <div className="mt-4 grid gap-3">
          <Segmented value={b.kind} onChange={(v) => upd({ kind: v })} options={[{ value: "boiler", label: "Газовый котёл" }, { value: "water_heater", label: "Бойлер" }, { value: "other", label: "Другое" }]} />
          <label className="flex flex-col gap-1 text-xs text-navy/70">
            Модель
            <input className="input h-11 text-base" value={b.model} onChange={(e) => upd({ model: e.target.value })} placeholder="Например, Ariston …" />
          </label>
          <Segmented value={b.wall} onChange={(v) => upd({ wall: v })} options={cfg.walls.map((w) => ({ value: w.id, label: `Стена ${w.id}` }))} />
          <div className="grid grid-cols-2 gap-3">
            <MmField label="От левого края стены" value={b.x} onChange={(v) => upd({ x: v ?? 0 })} />
            <MmField label="Высота установки (низ)" value={b.mountHeight} max={3000} onChange={(v) => upd({ mountHeight: v ?? 0 })} />
            <MmField label="Ширина" value={b.width} min={100} onChange={(v) => upd({ width: v ?? 100 })} />
            <MmField label="Высота" value={b.height} min={100} onChange={(v) => upd({ height: v ?? 100 })} />
            <MmField label="Глубина" value={b.depth} min={50} onChange={(v) => upd({ depth: v ?? 50 })} />
            <MmField label="Отступ по бокам" value={b.clearanceSide} allowEmpty hint="Если не знаете — оставьте пустым" onChange={(v) => upd({ clearanceSide: v })} />
            <MmField label="Отступ сверху" value={b.clearanceTop} allowEmpty onChange={(v) => upd({ clearanceTop: v })} />
          </div>
          <label className="flex items-center gap-2 text-sm text-navy">
            <input type="checkbox" className="h-5 w-5" checked={b.keepFloorClear} onChange={(e) => upd({ keepFloorClear: e.target.checked })} />
            Под оборудованием нельзя ставить мебель
          </label>
          <label className="flex flex-col gap-1 text-xs text-navy/70">
            Трубы, вентиляция, обслуживание
            <textarea className="input text-sm" rows={2} value={b.notes} onChange={(e) => upd({ notes: e.target.value })} />
          </label>
          <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
            Конструктор не подтверждает, что оборудование можно закрыть мебелью. Отступы и вентиляцию проверит специалист Molly Home по инструкции производителя.
          </p>
        </div>
      )}
    </>
  );
}

// --- Steps 4–7: modules --------------------------------------------------------

export function ModulesStep({ n, title, intro, groups, cfg, set, catalog, settings, heights, selected, setSelected, extra }: StepProps & { n: number; title: string; intro: string; groups: ModuleGroup[]; extra?: React.ReactNode }) {
  const [wall, setWall] = useState<WallId>(cfg.walls[0]?.id ?? "A");
  const types = catalog.modules.filter((t) => t.active && groups.includes(t.group));
  const layers = new Set(types.map((t) => layerFor(t)));
  const placed = cfg.modules.filter((m) => m.wall === wall && layers.has(m.layer) && types.some((t) => t.code === m.code)).sort((a, b) => a.x - b.x);

  const [noRoom, setNoRoom] = useState<string | null>(null);
  const add = (t: ModuleType) => {
    const layer = layerFor(t);
    // The default width first; if it does not fit, the narrowest allowed one.
    const widths = [defaultWidth(t), ...widthChoices(t)].filter((w): w is number => !!w);
    for (const width of widths) {
      const x = firstFreeX(cfg, catalog, settings, heights, wall, layer, width);
      if (x == null) continue;
      const id = newId();
      const m: PlacedModule = { id, code: t.code, wall, layer, x, width, height: null, ...(layer === "tall" ? { facade: null } : {}) };
      set((c) => ({ ...c, modules: [...c.modules, m] }));
      setSelected(id);
      setNoRoom(null);
      return;
    }
    const gap = widestGap(cfg, catalog, settings, heights, wall, layer);
    setNoRoom(
      `На стене ${wall} нет места для «${t.name}»${gap > 0 ? `: свободно не больше ${gap} мм подряд` : ""}. Уменьшите или удалите другой модуль${cfg.walls.length > 1 ? " или выберите другую стену" : ""}.`,
    );
  };

  return (
    <>
      <StepTitle n={n} title={title}>{intro}</StepTitle>
      {cfg.walls.length > 1 && <Segmented value={wall} onChange={setWall} options={cfg.walls.map((w) => ({ value: w.id, label: `Стена ${w.id}` }))} />}
      {extra}

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-navy">
          На стене {wall} {placed.length > 0 && <span className="font-normal text-navy/65">· {placed.length}</span>}
        </h3>
        {placed.length === 0 ? (
          <p className="rounded-xl border border-dashed border-navy/15 p-3 text-sm text-navy/65">Пока пусто. Нажмите на модуль ниже, чтобы добавить его.</p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {placed.map((m) => (
              <PlacedRow key={m.id} m={m} {...{ cfg, set, catalog, settings, heights, selected, setSelected }} />
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-navy">Добавить</h3>
        {noRoom && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{noRoom}</p>}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {types.map((t) => {
            const w = defaultWidth(t);
            return (
              <button
                key={t.code}
                type="button"
                disabled={!w}
                onClick={() => add(t)}
                title={t.description}
                className="group flex min-w-0 flex-col items-center gap-1 rounded-2xl border border-navy/10 bg-white p-2 text-center transition hover:border-navy/40 disabled:opacity-50"
              >
                <ModuleThumb type={t} className="h-16 w-16" />
                <span className="text-xs font-medium leading-snug text-navy [overflow-wrap:anywhere]">{t.name}</span>
                <span className="text-xs text-navy/65">{w ? describeWidthRule(t.width) : "размер уточнит специалист"}</span>
                <span className="mt-0.5 text-xs font-semibold text-navy/0 transition group-hover:text-navy/70">+ добавить</span>
              </button>
            );
          })}
        </div>
      </section>
    </>
  );
}

function PlacedRow({ m, cfg, set, catalog, selected, setSelected }: StepProps & { m: PlacedModule }) {
  const t = catalog.modules.find((x) => x.code === m.code);
  if (!t) return null;
  const upd = (patch: Partial<PlacedModule>) => set((c) => ({ ...c, modules: c.modules.map((x) => (x.id === m.id ? { ...x, ...patch } : x)) }));
  const choices = widthChoices(t);
  const mechanisms = catalog.hardwareItems.filter((h) => h.active && t.compatibleHardware?.includes(h.code));
  const hasWindow = cfg.openings.some((o) => o.kind === "window" && o.wall === m.wall);
  const open = selected === m.id;
  return (
    <div className={`rounded-2xl border bg-white ${open ? "border-[#D4A017] p-3 ring-2 ring-[#D4A017]/30" : "border-navy/10 px-2 py-1.5"}`}>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setSelected(open ? null : m.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-expanded={open}>
          <ModuleThumb type={t} className="h-9 w-9 shrink-0" />
          <span className="min-w-0 flex-1 text-sm text-navy [overflow-wrap:anywhere]">{t.name}</span>
          <span className="shrink-0 text-xs text-navy/65">{m.width} мм</span>
        </button>
        <button
          type="button"
          aria-label="Удалить"
          onClick={() => set((c) => ({ ...c, modules: c.modules.filter((x) => x.id !== m.id), appliances: c.appliances.map((a) => (a.moduleId === m.id ? { ...a, moduleId: null } : a)) }))}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-navy/40 hover:bg-red-50 hover:text-red-600"
        >
          <Close />
        </button>
      </div>
      {open && (
        <>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-xs text-navy/70">
          Ширина
          {choices.length ? (
            <select className="input h-11" value={m.width} onChange={(e) => upd({ width: Number(e.target.value) })}>
              {!choices.includes(m.width) && <option value={m.width}>{m.width} мм (не по каталогу)</option>}
              {choices.map((w) => (
                <option key={w} value={w}>{w} мм</option>
              ))}
            </select>
          ) : (
            <input className="input h-11" type="number" value={m.width} onChange={(e) => upd({ width: Math.max(1, Math.round(Number(e.target.value) || 0)) })} />
          )}
        </label>
        <MmField label="От левого края стены" value={m.x} min={-2000} onChange={(v) => upd({ x: v ?? 0 })} />
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <SmallButton onClick={() => upd({ x: m.x - 50 })}><ArrowLeft /> 50</SmallButton>
        <SmallButton onClick={() => upd({ x: m.x + 50 })}>50 <ArrowRight /></SmallButton>
        {t.role === "sink" && hasWindow && <SmallButton onClick={() => set((c) => centreOnWindow(c, m.id))}>По центру окна</SmallButton>}
      </div>
      {t.group === "corner" && (
        <div className="mt-2 grid gap-2">
          <Segmented value={m.handing ?? "left"} onChange={(v) => upd({ handing: v })} options={[{ value: "left", label: "Левое исполнение" }, { value: "right", label: "Правое исполнение" }]} />
          {mechanisms.length > 0 && (
            <select className="input h-11" value={m.mechanism ?? ""} onChange={(e) => upd({ mechanism: e.target.value || null })} aria-label="Механизм">
              <option value="">Без механизма</option>
              {mechanisms.map((h) => (
                <option key={h.code} value={h.code}>{h.name}{h.customerSupplied ? " (покупаете сами)" : ""}</option>
              ))}
            </select>
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
}

export function WallLayoutExtra({ cfg, set, catalog, settings, heights }: StepProps) {
  return (
    <div className="mt-4 grid gap-2 sm:grid-cols-2">
      <ChoiceCard visual={<ShapeThumb shape={cfg.shape} className="h-12 w-12" />} title="Симметрично с нижними" description="Верхний шкаф над каждым нижним, кроме окна и техзоны" selected={cfg.wallLayout === "match_base"} onClick={() => set((c) => mirrorBaseToWall(c, catalog, settings, heights))} />
      <ChoiceCard visual={<ShapeThumb shape={cfg.shape} className="h-12 w-12" />} title="Индивидуально" description="Расставлю верхние сам" selected={cfg.wallLayout === "individual"} onClick={() => set((c) => ({ ...c, wallLayout: "individual" }))} />
      <div className="sm:col-span-2">
        <MmField label="Антресоли над верхним рядом (пусто — без антресолей)" value={cfg.mezzanineHeight} allowEmpty min={0} max={900} hint={`Минимум ${settings.mezzanineMinHeight.value ?? "—"} мм. Верхний ряд — ${heights.wallRow} мм.`} onChange={(v) => set((c) => ({ ...c, mezzanineHeight: v }))} />
      </div>
    </div>
  );
}

// --- Step 8: materials -----------------------------------------------------------

function Fill({ hex, imageUrl }: { hex: string; imageUrl?: string | null }) {
  // eslint-disable-next-line @next/next/no-img-element
  return imageUrl ? <img src={imageUrl} alt="" className="h-full w-full object-cover" /> : <span className="block h-full w-full border border-black/5" style={{ background: hex }} />;
}

function Palette({ materials, kind, value, onPick, auto }: { materials: Material[]; kind: Material["kind"]; value: string | null; onPick: (code: string) => void; auto?: { hex: string; name: string | null; selected: boolean; onPick: () => void } }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {auto && <Tile visual={<Fill hex={auto.hex} />} title="Как корпус" subtitle={auto.name ?? undefined} selected={auto.selected} onClick={auto.onPick} />}
      {materials
        .filter((m) => m.active && m.kind === kind)
        .map((m) => (
          <Tile key={m.code} visual={<Fill hex={m.hex} imageUrl={m.imageUrl} />} title={m.name} selected={value === m.code} onClick={() => onPick(m.code)} />
        ))}
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <div>
        <h3 className="text-sm font-semibold text-navy">{title}</h3>
        {hint && <p className="text-xs text-navy/65">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export function MaterialsStep({ cfg, set, catalog }: StepProps) {
  const mats = cfg.materials;
  const setMats = (patch: Partial<KitchenConfig["materials"]>) => set((c) => ({ ...c, materials: { ...c.materials, ...patch } }));
  const carcass = catalog.materials.find((m) => m.code === mats.carcass);
  const talls = cfg.modules.filter((m) => m.layer === "tall");
  const hasMezz = cfg.modules.some((m) => m.layer === "mezzanine");
  const facadeKeys = (hasMezz ? (["wallFacade", "mezzanineFacade"] as const) : (["wallFacade"] as const));

  return (
    <>
      <StepTitle n={8} title="Материалы">Все фасады гладкие, из готовых плит, без фрезеровки.</StepTitle>
      <div className="flex flex-col gap-6">
        <Section title="Корпус" hint="Один для всех модулей, пеналов и антресолей">
          <Palette materials={catalog.materials} kind="carcass" value={mats.carcass} onPick={(code) => setMats({ carcass: code })} />
        </Section>
        <Section title="Фасады нижних модулей">
          <Palette materials={catalog.materials} kind="facade" value={mats.baseFacade} onPick={(code) => setMats({ baseFacade: code })} />
        </Section>
        {facadeKeys.map((key) => (
          <Section key={key} title={key === "wallFacade" ? "Фасады верхних модулей" : "Фасады антресолей"}>
            <Palette
              materials={catalog.materials}
              kind="facade"
              value={mats[key].mode === "manual" ? (mats[key] as { material: string }).material : null}
              onPick={(code) => setMats({ [key]: { mode: "manual", material: code } })}
              auto={{ hex: carcass?.hex ?? "#eeeeee", name: carcass?.name ?? null, selected: mats[key].mode === "auto", onPick: () => setMats({ [key]: { mode: "auto" } }) }}
            />
          </Section>
        ))}
        {talls.map((t) => (
          <Section key={t.id} title={`Фасад: ${catalog.modules.find((x) => x.code === t.code)?.name ?? "пенал"}, стена ${t.wall}`} hint="Корпус пенала как у кухни, фасад можно выбрать отдельно">
            <Palette materials={catalog.materials} kind="facade" value={t.facade ?? null} onPick={(code) => set((c) => ({ ...c, modules: c.modules.map((m) => (m.id === t.id ? { ...m, facade: code } : m)) }))} />
          </Section>
        ))}
      </div>
    </>
  );
}

// --- Step 9: handles, step 10: hardware --------------------------------------------

export function HandlesStep({ cfg, set, catalog }: StepProps) {
  return (
    <>
      <StepTitle n={9} title="Ручки и открывание" />
      <div className="grid gap-2">
        {catalog.handles.filter((h) => h.active).map((h) => (
          <ChoiceCard key={h.code} visual={<HandleIcon code={h.code} />} title={h.name} selected={cfg.handle === h.code} onClick={() => set((c) => ({ ...c, handle: h.code }))} />
        ))}
      </div>
    </>
  );
}

function HandleIcon({ code }: { code: string }) {
  return (
    <svg viewBox="0 0 64 64" className="h-14 w-14" aria-hidden>
      <rect width="64" height="64" rx="10" fill="#F4F2EE" />
      <rect x="10" y="22" width="44" height="32" fill="#fff" stroke="#182B4C" strokeWidth={1.5} />
      {code.includes("gola") ? <rect x="10" y="14" width="44" height="6" fill="#1E1E1E" /> : <rect x="26" y="26" width="12" height="3" fill="#1E1E1E" />}
    </svg>
  );
}

export function HardwareStep({ cfg, set, catalog }: StepProps) {
  return (
    <>
      <StepTitle n={10} title="Фурнитура">Петли, направляющие и механизмы одного бренда.</StepTitle>
      <div className="grid grid-cols-2 gap-2">
        {catalog.hardwareBrands.filter((b) => b.active).map((b) => (
          <Tile key={b.code} visual={<BrandLogo code={b.code} name={b.name} logoUrl={b.logoUrl ?? null} />} title={b.logoUrl ? b.name : ""} selected={cfg.hardwareBrand === b.code} onClick={() => set((c) => ({ ...c, hardwareBrand: b.code }))} />
        ))}
      </div>
    </>
  );
}

const BRAND_COLORS: Record<string, string> = { higold: "#00A0DC", blum: "#F26522" };

/** The logo uploaded in the admin panel; until then the name in the brand's colour. */
function BrandLogo({ code, name, logoUrl }: { code: string; name: string; logoUrl: string | null }) {
  if (logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logoUrl} alt={name} className="h-full w-full bg-white object-contain p-4" />;
  }
  return (
    <span className="flex h-full w-full items-center justify-center bg-[#F4F2EE] px-3 font-heading text-xl font-extrabold tracking-wider" style={{ color: BRAND_COLORS[code.toLowerCase()] ?? "#182B4C" }}>
      {name.toUpperCase()}
    </span>
  );
}

// --- Step 11: appliances -----------------------------------------------------------

const APPLIANCE_ORDER: ApplianceCategory[] = ["hob", "oven", "microwave", "hood", "dishwasher", "fridge"];
const PLACE_ROLES: Record<ApplianceCategory, string[]> = {
  hob: ["hob"],
  oven: ["oven", "oven_microwave"],
  microwave: ["microwave", "oven_microwave"],
  hood: ["hood", "hob"],
  dishwasher: ["dishwasher"],
  fridge: ["fridge"],
  other: ["plain", "custom", "technical"],
};

export function AppliancesStep({ cfg, set, catalog, setSelected }: StepProps) {
  return (
    <>
      <StepTitle n={11} title="Бытовая техника">Техника по умолчанию чёрная и в стоимость не входит. Место для каждой выберите сами.</StepTitle>
      <div className="grid gap-3">
        {APPLIANCE_ORDER.map((cat) => {
          const a = cfg.appliances.find((x) => x.category === cat);
          const places = cfg.modules.filter((m) => PLACE_ROLES[cat].includes(catalog.modules.find((t) => t.code === m.code)?.role ?? ""));
          const models = catalog.appliances.filter((m) => m.category === cat);
          return (
            <ChoiceCard key={cat} visual={<ApplianceIcon cat={cat} />} title={APPLIANCE_LABELS[cat]} selected={!!a} note={a && !a.model ? "Модель не выбрана: размещение предварительное" : undefined}>
              <span className="mt-2 flex flex-wrap gap-2">
                {a ? (
                  <SmallButton tone="danger" onClick={() => set((c) => ({ ...c, appliances: c.appliances.filter((x) => x.id !== a.id) }))}>Не нужна</SmallButton>
                ) : (
                  <SmallButton tone="primary" onClick={() => set((c) => ({ ...c, appliances: [...c.appliances, { id: newId("ap"), category: cat, model: null, moduleId: null }] }))}>Будет</SmallButton>
                )}
              </span>
              {a && (
                <span className="mt-2 flex flex-col gap-2">
                  {places.length === 0 ? (
                    <span className="text-xs text-amber-700">Сначала добавьте подходящий модуль.</span>
                  ) : (
                    <span className="flex flex-wrap gap-2">
                      {places.map((p) => (
                        <SmallButton key={p.id} tone={a.moduleId === p.id ? "primary" : "default"} onClick={() => { setSelected(p.id); set((c) => ({ ...c, appliances: c.appliances.map((x) => (x.id === a.id ? { ...x, moduleId: p.id } : x)) })); }}>
                          {catalog.modules.find((t) => t.code === p.code)?.name}, стена {p.wall}
                        </SmallButton>
                      ))}
                    </span>
                  )}
                  {models.length > 0 && (
                    <select className="input h-11" value={a.model ?? ""} onChange={(e) => set((c) => ({ ...c, appliances: c.appliances.map((x) => (x.id === a.id ? { ...x, model: e.target.value || null } : x)) }))}>
                      <option value="">Модель пока не знаю</option>
                      {models.map((m) => (
                        <option key={m.code} value={m.code}>{m.name} — {m.width}×{m.height}×{m.depth}</option>
                      ))}
                    </select>
                  )}
                </span>
              )}
            </ChoiceCard>
          );
        })}
      </div>
    </>
  );
}

function ApplianceIcon({ cat }: { cat: ApplianceCategory }) {
  return (
    <svg viewBox="0 0 64 64" className="h-14 w-14" aria-hidden>
      <rect width="64" height="64" rx="10" fill="#F4F2EE" />
      {cat === "hob" && <><rect x="10" y="26" width="44" height="12" rx="2" fill="#1E1E1E" /><circle cx="22" cy="32" r="3" fill="#555" /><circle cx="42" cy="32" r="3" fill="#555" /></>}
      {cat === "oven" && <><rect x="14" y="14" width="36" height="36" rx="3" fill="#1E1E1E" /><rect x="20" y="24" width="24" height="18" fill="#444" /></>}
      {cat === "microwave" && <><rect x="10" y="20" width="44" height="24" rx="3" fill="#1E1E1E" /><rect x="15" y="25" width="26" height="14" fill="#444" /></>}
      {cat === "hood" && <path d="M26 12 h12 v14 l12 12 h-36 l12 -12z" fill="#1E1E1E" />}
      {cat === "dishwasher" && <><rect x="16" y="12" width="32" height="40" rx="3" fill="#1E1E1E" /><rect x="20" y="16" width="24" height="4" fill="#555" /></>}
      {cat === "fridge" && <><rect x="18" y="6" width="28" height="52" rx="3" fill="#1E1E1E" /><line x1="18" y1="26" x2="46" y2="26" stroke="#555" strokeWidth={2} /></>}
    </svg>
  );
}

// --- Step 12–13: countertop, apron, sink ----------------------------------------------

export function CountertopStep({ cfg, set, catalog, goTo }: StepProps) {
  const ct = catalog.materials.find((m) => m.code === cfg.materials.countertop);
  const hasSink = cfg.modules.some((m) => catalog.modules.find((t) => t.code === m.code)?.role === "sink");
  return (
    <>
      <StepTitle n={12} title="Столешница и фартук">Фартук делается из того же материала, что и столешница, отдельно его выбирать не нужно.</StepTitle>
      <div className="flex flex-col gap-6">
        <Section title="Столешница">
          <Palette materials={catalog.materials} kind="countertop" value={cfg.materials.countertop} onPick={(code) => set((c) => ({ ...c, materials: { ...c.materials, countertop: code } }))} />
          <div className="w-40">
            <MmField label="Толщина" value={cfg.materials.countertopThickness} min={12} max={80} onChange={(v) => set((c) => ({ ...c, materials: { ...c.materials, countertopThickness: v ?? 38 } }))} />
          </div>
        </Section>
        <div className="flex flex-col gap-2">
          <InfoRow visual={<Swatch hex={ct?.hex ?? "#eeeeee"} imageUrl={ct?.imageUrl} className="h-12 w-12" />} title="Фартук">
            <span className="text-xs text-navy/70">{ct ? `${ct.name}, в цвет столешницы. Выбирается автоматически.` : "Будет в цвет столешницы: сначала выберите её выше."}</span>
          </InfoRow>
          <InfoRow
            visual={<svg viewBox="0 0 64 64" className="h-12 w-12" aria-hidden><rect width="64" height="64" rx="10" fill="#F4F2EE" /><rect x="12" y="26" width="40" height="16" rx="4" fill="#1E1E1E" /><path d="M32 10 v12 h8" stroke="#1E1E1E" strokeWidth={3} fill="none" /></svg>}
            title="Мойка и смеситель"
          >
            {hasSink ? (
              <span className="text-xs text-navy/70">Чёрная гранитная мойка и чёрный смеситель. Их покупаете вы, вырез сделаем по модели.</span>
            ) : (
              <>
                <span className="text-xs text-navy/70">Мойка ставится в модуль под мойку. Его пока нет в проекте.</span>
                {goTo && (
                  <span>
                    <SmallButton tone="primary" onClick={() => goTo(3)}>Добавить модуль под мойку</SmallButton>
                  </span>
                )}
              </>
            )}
          </InfoRow>
        </div>
      </div>
    </>
  );
}

export type { Layer };
