"use client";

import type { KitchenAnalysis } from "@/lib/kitchen";
import { formatSum } from "@/lib/kitchen/labels";
import type { Catalog, EstimateLine, Issue, KitchenConfig } from "@/lib/kitchen/types";
import { Segmented } from "./ui";

const SEVERITY = {
  error: { label: "Конфликт", cls: "border-red-200 bg-red-50 text-red-800" },
  warning: { label: "Внимание", cls: "border-amber-200 bg-amber-50 text-amber-900" },
  specialist: { label: "Проверит специалист", cls: "border-sky-200 bg-sky-50 text-sky-900" },
} as const;

export function IssuesList({ issues, onPick }: { issues: Issue[]; onPick?: (id: string) => void }) {
  if (issues.length === 0) return <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">Конфликтов нет.</p>;
  const order = { error: 0, warning: 1, specialist: 2 };
  // The same message for several elements (e.g. five appliances without a model) is shown once.
  const grouped = new Map<string, Issue & { count: number }>();
  for (const i of issues) {
    const key = `${i.severity}|${i.wall ?? ""}|${i.message}`;
    const g = grouped.get(key);
    if (g) g.count++;
    else grouped.set(key, { ...i, count: 1 });
  }
  return (
    <ul className="flex flex-col gap-2">
      {[...grouped.values()].sort((a, b) => order[a.severity] - order[b.severity]).map((i, n) => (
        <li key={`${i.code}-${n}`}>
          <button type="button" onClick={() => i.refs?.[0] && onPick?.(i.refs[0])} className={`w-full rounded-xl border p-3 text-left text-sm ${SEVERITY[i.severity].cls}`}>
            <span className="block text-[11px] font-semibold uppercase tracking-wide opacity-70">
              {SEVERITY[i.severity].label}
              {i.wall ? ` · стена ${i.wall}` : ""}
            </span>
            {i.message}
            {i.count > 1 && <span className="ml-1 font-semibold">×{i.count}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Line({ l }: { l: EstimateLine }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 text-sm">
      <span className="text-navy/80">
        {l.label}
        {!l.approved && l.total != null && <span className="ml-1 text-[11px] text-amber-700">предварительно</span>}
        {l.total == null && l.note && <span className="block text-xs text-amber-700">{l.note}</span>}
      </span>
      <span className="shrink-0 font-semibold text-navy">{l.total != null ? formatSum(l.total) : "—"}</span>
    </div>
  );
}

export function EstimateView({ analysis, cfg, set }: { analysis: KitchenAnalysis; cfg: KitchenConfig; set?: (fn: (c: KitchenConfig) => KitchenConfig) => void }) {
  const e = analysis.estimate;
  return (
    <div className="flex flex-col gap-3">
      {set && (
        <div>
          <Segmented
            value={cfg.mode}
            onChange={(mode) => set((c) => ({ ...c, mode }))}
            options={[
              { value: "quick", label: "Быстрый расчёт" },
              { value: "exact", label: "Точный расчёт" },
            ]}
          />
          <p className="mt-1 text-xs text-navy/50">
            {cfg.mode === "quick" ? "По погонным метрам и высоте кухни." : "По каждому модулю, фурнитуре и ручкам."} Режимы не складываются: включённый заменяет другой.
          </p>
        </div>
      )}
      <div className="divide-y divide-navy/5">
        {e.furniture.map((l) => <Line key={l.code} l={l} />)}
        {e.countertop && <Line l={e.countertop} />}
        {e.apron && <Line l={e.apron} />}
      </div>
      <div className="flex items-baseline justify-between border-t border-navy/10 pt-3">
        <span className="text-sm text-navy/60">Предварительно</span>
        <span className="font-heading text-2xl font-bold text-navy">{formatSum(e.total)}</span>
      </div>
      {!e.complete && <p className="text-xs text-amber-700">Часть позиций без цены: их стоимость уточнит менеджер.</p>}
      <p className="text-xs text-navy/50">Расчёт предварительный и требует проверки специалистом Molly Home. Прайс: {e.priceVersionLabel}.</p>
      {e.selfPurchases.length > 0 && (
        <div className="rounded-xl bg-navy/[0.03] p-3">
          <p className="text-xs font-semibold text-navy">Приобретается заказчиком самостоятельно</p>
          <ul className="mt-1 text-xs text-navy/70">
            {e.selfPurchases.map((s, i) => (
              <li key={i}>
                {s.label} — {s.detail}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function ModulesList({ cfg, catalog, selected, onPick }: { cfg: KitchenConfig; catalog: Catalog; selected?: string | null; onPick?: (id: string) => void }) {
  const layers = { base: "низ", wall: "верх", tall: "пенал", mezzanine: "антресоль" } as const;
  return (
    <div className="flex flex-col gap-3">
      {cfg.walls.map((w) => {
        const ms = cfg.modules.filter((m) => m.wall === w.id).sort((a, b) => a.layer.localeCompare(b.layer) || a.x - b.x);
        return (
          <div key={w.id}>
            <p className="text-xs font-semibold text-navy/60">Стена {w.id} · {w.length} мм</p>
            {ms.length === 0 ? (
              <p className="text-xs text-navy/40">пусто</p>
            ) : (
              <ul className="mt-1 text-sm">
                {ms.map((m) => (
                  <li key={m.id}>
                    <button type="button" onClick={() => onPick?.(m.id)} className={`flex w-full justify-between gap-2 rounded-lg px-2 py-1 text-left ${selected === m.id ? "bg-[#D4A017]/15" : "hover:bg-navy/5"}`}>
                      <span className="text-navy/80">{catalog.modules.find((t) => t.code === m.code)?.name ?? m.code} <span className="text-navy/40">· {layers[m.layer]}</span></span>
                      <span className="shrink-0 text-navy/60">{m.width}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
