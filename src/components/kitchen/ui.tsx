"use client";

import type { ReactNode } from "react";

/** A choice card: picture or scheme, name, short description and limits (§2). */
export function ChoiceCard({
  visual,
  title,
  description,
  note,
  selected,
  onClick,
  disabled,
  children,
}: {
  visual: ReactNode;
  title: string;
  description?: string;
  note?: string;
  selected?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  children?: ReactNode;
}) {
  const body = (
    <>
      <span className="shrink-0">{visual}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
        <span className="text-sm font-semibold text-navy">{title}</span>
        {description && <span className="text-xs text-navy/60">{description}</span>}
        {note && <span className="text-[11px] text-amber-700">{note}</span>}
        {children}
      </span>
    </>
  );
  const cls = `flex w-full items-start gap-3 rounded-2xl border p-3 transition ${
    selected ? "border-navy bg-navy/[0.04] ring-2 ring-navy/20" : "border-navy/10 bg-white hover:border-navy/30"
  } ${disabled ? "opacity-50" : ""}`;
  return onClick ? (
    <button type="button" onClick={onClick} disabled={disabled} className={cls} aria-pressed={selected}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function MmField({
  label,
  value,
  onChange,
  min = 0,
  max = 20000,
  step = 10,
  allowEmpty,
  hint,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  allowEmpty?: boolean;
  hint?: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs text-navy/60">
      <span>{label}</span>
      <span className="flex items-center gap-2">
        <input
          type="number"
          inputMode="numeric"
          className="input h-11 w-full text-base text-navy"
          value={value ?? ""}
          min={min}
          max={max}
          step={step}
          onChange={(e) => {
            if (e.target.value === "") return onChange(allowEmpty ? null : min);
            const n = Math.round(Number(e.target.value));
            if (Number.isFinite(n)) onChange(Math.max(min, Math.min(max, n)));
          }}
        />
        <span className="text-navy/40">мм</span>
      </span>
      {hint && <span className="text-[11px] text-navy/40">{hint}</span>}
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-navy/[0.05] p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`min-h-9 shrink-0 whitespace-nowrap rounded-full px-3 text-sm transition ${value === o.value ? "bg-white font-semibold text-navy shadow-sm" : "text-navy/60"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function StepTitle({ n, title, children }: { n: number; title: string; children?: ReactNode }) {
  return (
    <div className="mb-4">
      <p className="text-xs font-medium uppercase tracking-wide text-navy/40">Шаг {n}</p>
      <h2 className="font-heading text-xl font-bold text-navy">{title}</h2>
      {children && <p className="mt-1 text-sm text-navy/60">{children}</p>}
    </div>
  );
}

export function SmallButton({ children, onClick, tone = "default", disabled }: { children: ReactNode; onClick: () => void; tone?: "default" | "danger" | "primary"; disabled?: boolean }) {
  const tones = {
    default: "border-navy/15 text-navy hover:bg-navy/5",
    danger: "border-red-200 text-red-700 hover:bg-red-50",
    primary: "border-navy bg-navy text-white hover:bg-navy/90",
  };
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={`min-h-9 rounded-full border px-3 text-xs font-medium transition disabled:opacity-40 ${tones[tone]}`}>
      {children}
    </button>
  );
}

/**
 * A compact tile for colours, materials and brands: picture on top, the
 * name underneath on as many lines as it needs, so nothing is clipped.
 */
export function Tile({ visual, title, subtitle, selected, onClick }: { visual: ReactNode; title: string; subtitle?: string; selected?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`relative flex min-w-0 flex-col items-stretch gap-1.5 rounded-2xl border p-1.5 pb-2 text-left transition ${
        selected ? "border-navy ring-2 ring-navy/20" : "border-navy/10 bg-white hover:border-navy/30"
      }`}
    >
      <span className="block aspect-[5/3] w-full overflow-hidden rounded-xl">{visual}</span>
      {title && <span className="px-1 text-xs font-medium leading-snug text-navy [overflow-wrap:anywhere]">{title}</span>}
      {subtitle && <span className="-mt-1 px-1 text-[11px] leading-snug text-navy/50">{subtitle}</span>}
      {selected && (
        <span className="absolute right-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-navy text-white shadow" aria-hidden>
          <svg viewBox="0 0 12 12" className="h-3 w-3"><path d="M2.5 6.2 5 8.5l4.5-5" stroke="currentColor" strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
      )}
    </button>
  );
}

/** A plain information row: says what follows from other choices, is not itself a choice. */
export function InfoRow({ visual, title, children }: { visual: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-navy/[0.03] p-3">
      <span className="shrink-0">{visual}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
        <span className="font-semibold text-navy">{title}</span>
        {children}
      </span>
    </div>
  );
}
