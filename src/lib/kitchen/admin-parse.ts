// Turns what the admin panel posts into checked catalog values. Pure
// functions, so the rules are tested without a database. Anything malformed
// is reported back instead of being saved half-right.

import { PRICE_RULE_LABELS } from "./labels";
import type { ModuleGroup, ModuleRole, WidthRule } from "./types";

export class AdminInputError extends Error {}

const CODE_RE = /^[a-z0-9][a-z0-9-]{1,48}$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const GROUPS: ModuleGroup[] = ["base", "wall", "tall", "corner", "mezzanine"];
const ROLES: ModuleRole[] = ["plain", "sink", "hob", "dishwasher", "dish_drainer", "hood", "oven", "microwave", "oven_microwave", "fridge", "corner", "technical", "custom"];

type Raw = Record<string, unknown>;

export function parseRows(raw: FormDataEntryValue | null): Raw[] {
  if (typeof raw !== "string") return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : [];
  } catch {
    throw new AdminInputError("Не удалось прочитать форму, обновите страницу.");
  }
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const bool = (v: unknown) => v === true;

/** A whole non-negative number, or null for an empty field. */
export function intOrNull(v: unknown, what: string): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/\s/g, ""));
  if (!Number.isSafeInteger(n) || n < 0) throw new AdminInputError(`${what}: нужно целое число не меньше нуля.`);
  return n;
}

function code(v: unknown, what: string) {
  const c = str(v).toLowerCase();
  if (!CODE_RE.test(c)) throw new AdminInputError(`${what}: код — латиница, цифры и дефис, 2–49 символов.`);
  return c;
}

/** "600, 700 800" → [600, 700, 800] */
export function parseWidths(v: unknown, what: string): number[] {
  const parts = str(v).split(/[\s,;]+/).filter(Boolean);
  const out = parts.map((p) => intOrNull(p, what)!);
  if (out.some((n) => n <= 0)) throw new AdminInputError(`${what}: ширины должны быть больше нуля.`);
  return [...new Set(out)].sort((a, b) => a - b);
}

export function parseWidthRule(row: Raw, what: string): WidthRule {
  const mode = str(row.widthMode);
  if (mode === "range") {
    const min = intOrNull(row.min, `${what}, мин.`);
    const max = intOrNull(row.max, `${what}, макс.`);
    const step = intOrNull(row.step, `${what}, шаг`);
    if (!min || !max || !step || min > max) throw new AdminInputError(`${what}: задайте мин., макс. и шаг (мин. ≤ макс.).`);
    return { mode, min, max, step };
  }
  if (mode === "list" || mode === "catalog") {
    const widths = parseWidths(row.widths, what);
    if (mode === "list" && widths.length === 0) throw new AdminInputError(`${what}: укажите хотя бы одну ширину.`);
    return { mode, widths };
  }
  throw new AdminInputError(`${what}: выберите, как задаётся ширина.`);
}

export function parseModuleRow(row: Raw) {
  const name = str(row.name);
  if (!name) throw new AdminInputError("У модуля должно быть название.");
  const group = str(row.group) as ModuleGroup;
  const role = str(row.role) as ModuleRole;
  if (!GROUPS.includes(group)) throw new AdminInputError(`«${name}»: выберите группу.`);
  if (!ROLES.includes(role)) throw new AdminInputError(`«${name}»: выберите назначение.`);
  const depth = intOrNull(row.depth, `«${name}», глубина`);
  if (!depth) throw new AdminInputError(`«${name}»: укажите глубину.`);
  return {
    code: code(row.code, `«${name}»`),
    group,
    role,
    name,
    description: str(row.description),
    widthRule: parseWidthRule(row, `«${name}»`),
    defaultWidth: intOrNull(row.defaultWidth, `«${name}», ширина по умолчанию`),
    height: intOrNull(row.height, `«${name}», высота`),
    depth,
    compatibleHardware: str(row.compatibleHardware).split(/[\s,;]+/).filter(Boolean),
    approved: bool(row.approved),
    active: bool(row.active),
    imageUrl: str(row.imageUrl) || null,
  };
}

export function parseMaterialRow(row: Raw) {
  const name = str(row.name);
  if (!name) throw new AdminInputError("У материала должно быть название.");
  const kind = str(row.kind);
  if (kind !== "carcass" && kind !== "facade" && kind !== "countertop") throw new AdminInputError(`«${name}»: выберите тип.`);
  const hex = str(row.hex);
  if (!HEX_RE.test(hex)) throw new AdminInputError(`«${name}»: цвет в формате #RRGGBB.`);
  return { code: code(row.code, `«${name}»`), kind, name, hex, active: bool(row.active), imageUrl: str(row.imageUrl) || null } as const;
}

export function parseNamedRow(row: Raw, what: string) {
  const name = str(row.name);
  if (!name) throw new AdminInputError(`${what}: укажите название.`);
  return { code: code(row.code, `«${name}»`), name, active: bool(row.active) };
}

export function parseApplianceRow(row: Raw) {
  const base = parseNamedRow(row, "Техника");
  const category = str(row.category);
  if (!["hob", "oven", "microwave", "hood", "dishwasher", "fridge", "other"].includes(category)) throw new AdminInputError(`«${base.name}»: выберите категорию.`);
  const dim = (k: string, label: string) => {
    const n = intOrNull(row[k], `«${base.name}», ${label}`);
    if (!n) throw new AdminInputError(`«${base.name}»: укажите ${label}.`);
    return n;
  };
  return { ...base, category: category as "hob", width: dim("width", "ширину"), height: dim("height", "высоту"), depth: dim("depth", "глубину") };
}

/** One price-rule row from the draft editor, typed by its key. */
export function parseRuleValue(key: string, raw: unknown): unknown {
  const spec = PRICE_RULE_LABELS[key];
  if (!spec) throw new AdminInputError(`Неизвестное правило ${key}.`);
  const s = typeof raw === "number" ? String(raw) : str(raw);
  if (s === "") return null;
  switch (spec.kind) {
    case "mm":
    case "sum":
      return intOrNull(s, spec.label);
    case "rounding":
      if (!["ceil", "floor", "proportional"].includes(s)) throw new AdminInputError(`${spec.label}: неизвестный вариант.`);
      return s;
    case "bool":
      if (s !== "yes" && s !== "no") throw new AdminInputError(`${spec.label}: да или нет.`);
      return s === "yes";
    case "apronUnit":
      if (!["set", "metre", "sqm"].includes(s)) throw new AdminInputError(`${spec.label}: неизвестная единица.`);
      return s;
  }
}

/** "600: 2 000 000; 800: 2 500 000" → { "600": 2000000, "800": 2500000 } */
export function parsePerWidth(v: unknown, what: string): Record<string, number> | undefined {
  const s = str(v);
  if (!s) return undefined;
  const out: Record<string, number> = {};
  for (const part of s.split(/[;\n]+/).map((p) => p.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)\s*[:=]\s*([\d\s]+)$/);
    if (!m) throw new AdminInputError(`${what}: пишите «ширина: цена», через точку с запятой.`);
    out[m[1]] = intOrNull(m[2], what)!;
  }
  return out;
}
