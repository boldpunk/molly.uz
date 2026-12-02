// Human names for settings and price-rule keys, shared by the admin panel
// and the client page. Keys themselves are defined in types.ts / rule-rows.ts.

import type { ModuleGroup, ModuleRole, ProductionSettings } from "./types";

export const SETTING_LABELS: Record<keyof ProductionSettings, { label: string; hint?: string; ref?: string }> = {
  baseCarcassWithDishwasher: { label: "Корпус нижнего модуля с ПММ, мм", ref: "§5" },
  baseCarcassWithoutDishwasher: { label: "Корпус нижнего модуля без ПММ, мм", hint: "Пусто — специалист подтверждает высоту в каждом проекте", ref: "§16 в.11" },
  standardLegs: { label: "Стандартные ножки, мм", ref: "§5" },
  legAdjustment: { label: "Регулировка ножек, мм", ref: "§5" },
  minLowerHeightWithDishwasher: { label: "Мин. высота нижней части без столешницы с ПММ, мм", ref: "§5" },
  wallRowHeight: { label: "Высота основного верхнего ряда, мм", ref: "§4 шаг 5" },
  mezzanineMinHeight: { label: "Минимальная высота антресолей, мм", ref: "§6" },
  baseDepth: { label: "Глубина нижних модулей, мм", hint: "Используется для углов и длины столешницы" },
  wallDepth: { label: "Глубина верхних модулей, мм" },
  cornerFiller: { label: "Добор в углу, мм" },
  boilerClearanceSide: { label: "Отступ от бойлера по бокам, мм", hint: "Пусто — определяет специалист по инструкции производителя", ref: "§16 в.1" },
  boilerClearanceTop: { label: "Отступ от бойлера сверху, мм", ref: "§16 в.1" },
};

export type RuleKind = "mm" | "sum" | "rounding" | "bool" | "apronUnit";

export const PRICE_RULE_LABELS: Record<string, { label: string; kind: RuleKind; hint?: string; ref?: string }> = {
  "linear.baseHeight": { label: "Базовая высота кухни, мм", kind: "mm", ref: "§5" },
  "linear.basePricePerMetre": { label: "Цена за п. м при базовой высоте, сум", kind: "sum", ref: "§5" },
  "linear.stepHeight": { label: "Шаг надбавки по высоте, мм", kind: "mm", ref: "§5" },
  "linear.stepPrice": { label: "Надбавка за шаг, сум/п. м", kind: "sum", ref: "§5" },
  "linear.rounding": { label: "Округление неполного шага", kind: "rounding", ref: "§16 в.9" },
  "linear.belowBasePricePerMetre": { label: "Цена за п. м ниже базовой высоты, сум", kind: "sum", hint: "Пусто — клиент видит «стоимость уточнит менеджер»", ref: "§16 в.8" },
  "linear.appliesToTall": { label: "Погонная цена включает пеналы", kind: "bool", ref: "§16 в.10" },
  "linear.appliesToMezzanine": { label: "Погонная цена включает антресоли", kind: "bool", ref: "§16 в.10" },
  "linear.appliesToCorner": { label: "Погонная цена включает угловые модули", kind: "bool", ref: "§16 в.10" },
  "countertop.pieceLength": { label: "Длина одной заготовки столешницы, мм", kind: "mm", hint: "В ТЗ «примерно 3–4 м»", ref: "§16 в.6" },
  "countertop.piecePrice": { label: "Цена одной заготовки столешницы, сум", kind: "sum", ref: "§4 шаг 12" },
  "apron.unit": { label: "Единица расчёта фартука", kind: "apronUnit", ref: "§16 в.7" },
  "apron.price": { label: "Цена фартука за единицу, сум", kind: "sum", ref: "§4 шаг 12" },
};

export const GROUP_LABELS: Record<ModuleGroup, string> = {
  base: "Нижние",
  wall: "Верхние",
  tall: "Пеналы",
  corner: "Угловые",
  mezzanine: "Антресоли",
};

export const ROLE_LABELS: Record<ModuleRole, string> = {
  plain: "Обычный",
  sink: "Под мойку",
  hob: "Под варочную панель",
  dishwasher: "Под ПММ",
  dish_drainer: "Под посудосушитель",
  hood: "Под вытяжку",
  oven: "Под духовку",
  microwave: "Под микроволновку",
  oven_microwave: "Под духовку и микроволновку",
  fridge: "Под холодильник",
  corner: "Угловой",
  technical: "Техническое оборудование",
  custom: "Индивидуальный",
};

export const MATERIAL_KIND_LABELS = { carcass: "Корпус", facade: "Фасад", countertop: "Столешница" } as const;

export const APPLIANCE_LABELS = {
  hob: "Варочная панель",
  oven: "Духовой шкаф",
  microwave: "Микроволновая печь",
  hood: "Вытяжка",
  dishwasher: "Посудомоечная машина",
  fridge: "Холодильник",
  other: "Другое",
} as const;

export const PROJECT_STATUS_LABELS = {
  draft: "Черновик",
  new: "Новая заявка",
  in_progress: "В обработке",
  measurement: "Требуется замер",
  constructor_review: "Проверка конструктора",
  price_agreement: "Согласование стоимости",
  contract: "Договор",
  closed: "Закрыта",
} as const;

export function formatSum(n: number) {
  return `${n.toLocaleString("ru-RU").replace(/,/g, " ")} сум`;
}

/** Bump when the consent text or the privacy page changes. */
export const CONSENT_VERSION = "privacy-2026-12";
