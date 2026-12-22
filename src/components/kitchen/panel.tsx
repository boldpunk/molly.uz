"use client";

import { ArrowRight } from "@/components/icons/ui";
import { useState } from "react";
import type { KitchenAnalysis } from "@/lib/kitchen";
import { formatSum } from "@/lib/kitchen/labels";
import type { Issue, KitchenConfig } from "@/lib/kitchen/types";
import { Segmented } from "./ui";

/** Issues that only mean «not chosen yet», with the step (index) where it is chosen. */
const TODO_STEP: Record<string, number> = {
  carcass_missing: 7,
  base_facade_missing: 7,
  tall_facade_missing: 7,
  handle_missing: 8,
  hardware_missing: 9,
  appliance_unplaced: 10,
  countertop_missing: 11,
};

function group(issues: Issue[]) {
  const seen = new Map<string, Issue & { count: number }>();
  for (const i of issues) {
    const key = `${i.severity}|${i.wall ?? ""}|${i.message}`;
    const g = seen.get(key);
    if (g) g.count++;
    else seen.set(key, { ...i, count: 1 });
  }
  const all = [...seen.values()];
  return {
    todo: all.filter((i) => i.code in TODO_STEP),
    conflicts: all.filter((i) => !(i.code in TODO_STEP) && i.severity !== "specialist"),
    specialist: all.filter((i) => !(i.code in TODO_STEP) && i.severity === "specialist"),
  };
}

export function issueCounts(issues: Issue[]) {
  const g = group(issues);
  return { conflicts: g.conflicts.filter((i) => i.severity === "error").length, todo: g.todo.length };
}

/**
 * The project check, ordered by what the client can do about it: real
 * conflicts first, then what is still to choose (a link to the step), and
 * what the specialist checks anyway folded away.
 */
export function ProjectCheck({ issues, onPick, onStep }: { issues: Issue[]; onPick: (id: string) => void; onStep: (step: number) => void }) {
  const [open, setOpen] = useState(false);
  const { todo, conflicts, specialist } = group(issues);
  if (todo.length + conflicts.length + specialist.length === 0) {
    return <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">Конфликтов нет, всё выбрано.</p>;
  }
  return (
    <div className="flex flex-col gap-3 text-sm">
      {conflicts.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {conflicts.map((i, n) => (
            <li key={`c${n}`}>
              <button
                type="button"
                onClick={() => i.refs?.[0] && onPick(i.refs[0])}
                className={`flex w-full gap-2 rounded-xl px-3 py-2 text-left ${i.severity === "error" ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-900"}`}
              >
                <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                <span>
                  {i.wall && <span className="font-semibold">Стена {i.wall}: </span>}
                  {i.message}
                  {i.count > 1 && <span className="ml-1 font-semibold">×{i.count}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {todo.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-navy/65">Осталось выбрать</p>
          <ul className="flex flex-wrap gap-1.5">
            {todo.map((i, n) => (
              <li key={`t${n}`}>
                <button type="button" onClick={() => onStep(TODO_STEP[i.code])} className="rounded-full border border-navy/15 px-3 py-1 text-xs text-navy hover:bg-navy/5">
                  {i.message.replace(/^Выберите\s*/i, "").replace(/\.$/, "").replace(/^./, (c) => c.toUpperCase())} <ArrowRight />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {specialist.length > 0 && (
        <div>
          <button type="button" onClick={() => setOpen((v) => !v)} className="text-xs text-navy/70 underline underline-offset-2 hover:text-navy">
            {open ? "Скрыть" : `Что ещё проверит специалист (${specialist.length})`}
          </button>
          {open && (
            <ul className="mt-2 flex flex-col gap-1.5 text-xs text-sky-900">
              {specialist.map((i, n) => (
                <li key={`s${n}`} className="rounded-lg bg-sky-50 px-3 py-2">
                  {i.message}
                  {i.count > 1 && <span className="ml-1 font-semibold">×{i.count}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/** Price: one number up front, the breakdown on request. */
export function PriceCard({ analysis, cfg, set }: { analysis: KitchenAnalysis; cfg: KitchenConfig; set: (fn: (c: KitchenConfig) => KitchenConfig) => void }) {
  const e = analysis.estimate;
  const lines = [...e.furniture, e.countertop, e.apron].filter((l): l is NonNullable<typeof l> => Boolean(l));
  const priced = lines.filter((l) => l.total != null);
  const open = lines.filter((l) => l.total == null);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-navy/65">Предварительная стоимость</p>
      <p className="font-heading text-3xl font-bold leading-tight text-navy">{formatSum(e.total)}</p>
      {open.length > 0 && <p className="text-xs text-amber-700">+ {open.length} {open.length === 1 ? "позиция" : "позиции"}, их стоимость уточнит менеджер</p>}
      <details className="group mt-1">
        <summary className="cursor-pointer list-none text-xs text-navy/70 underline underline-offset-2 hover:text-navy">Из чего складывается</summary>
        <div className="mt-3 flex flex-col gap-3">
          <Segmented
            value={cfg.mode}
            onChange={(mode) => set((c) => ({ ...c, mode }))}
            options={[
              { value: "quick", label: "По метрам" },
              { value: "exact", label: "По модулям" },
            ]}
          />
          <div className="divide-y divide-navy/5 text-sm">
            {priced.map((l) => (
              <div key={l.code} className="flex justify-between gap-3 py-1.5">
                <span className="text-navy/80">{l.label}</span>
                <span className="shrink-0 font-semibold text-navy">{formatSum(l.total!)}</span>
              </div>
            ))}
            {open.map((l) => (
              <div key={l.code} className="flex justify-between gap-3 py-1.5" title={l.note}>
                <span className="text-navy/70">{l.label}</span>
                <span className="shrink-0 text-xs text-amber-700">уточнит менеджер</span>
              </div>
            ))}
          </div>
          {e.selfPurchases.length > 0 && (
            <p className="text-xs text-navy/70">
              <span className="font-semibold text-navy/80">Покупаете сами: </span>
              {e.selfPurchases.map((s) => s.label.toLowerCase()).join(", ")}.
            </p>
          )}
          <p className="text-xs text-navy/65">Расчёт предварительный, его проверит специалист Molly Home. {e.priceVersionLabel}.</p>
        </div>
      </details>
    </div>
  );
}
