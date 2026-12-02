// Price rules are stored one row per key (`linear.basePricePerMetre`, …) so
// the admin panel can show and approve each value on its own. These two
// functions convert between those rows and the PriceRules object the engine
// uses; keep them the only place that knows the key names.

import type { Pending, PriceRules } from "./types";

export interface RuleRow {
  versionId: string;
  key: string;
  value: unknown;
  approved: boolean;
}

const PENDING_KEYS = {
  linear: ["baseHeight", "basePricePerMetre", "stepHeight", "stepPrice", "rounding", "belowBasePricePerMetre", "appliesToTall", "appliesToMezzanine", "appliesToCorner"],
  countertop: ["pieceLength", "piecePrice"],
  apron: ["unit", "price"],
} as const;

const MAP_KEYS = ["modules", "hardware", "handles"] as const;

export function priceRuleRows(versionId: string, rules: Omit<PriceRules, "versionId">): RuleRow[] {
  const rows: RuleRow[] = [];
  for (const [section, keys] of Object.entries(PENDING_KEYS)) {
    const group = rules[section as keyof typeof PENDING_KEYS] as unknown as Record<string, Pending<unknown>>;
    for (const key of keys) {
      rows.push({ versionId, key: `${section}.${key}`, value: group[key].value, approved: group[key].approved });
    }
  }
  for (const key of MAP_KEYS) rows.push({ versionId, key, value: rules[key], approved: true });
  return rows;
}

export function priceRulesFromRows(versionId: string, versionLabel: string, rows: Omit<RuleRow, "versionId">[]): PriceRules {
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const pending = (key: string) => {
    const row = byKey.get(key);
    return { value: (row?.value ?? null) as never, approved: row?.approved ?? false };
  };
  const section = <S extends keyof typeof PENDING_KEYS>(s: S) =>
    Object.fromEntries(PENDING_KEYS[s].map((k) => [k, pending(`${s}.${k}`)])) as unknown as PriceRules[S];
  const map = <K extends (typeof MAP_KEYS)[number]>(k: K) => (byKey.get(k)?.value ?? {}) as PriceRules[K];

  return {
    versionId,
    versionLabel,
    linear: section("linear"),
    countertop: section("countertop"),
    apron: section("apron"),
    modules: map("modules"),
    hardware: map("hardware"),
    handles: map("handles"),
  };
}
