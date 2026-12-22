// Checks the shape of a project sent from the browser before the server
// touches it. The browser's own analysis is never trusted: after this the
// server runs validate() and estimate() itself (§12).

import type { KitchenConfig, WallId } from "./types";

export class ConfigError extends Error {}

const WALL_IDS: WallId[] = ["A", "B", "C"];
const MAX_ITEMS = 200;

type R = Record<string, unknown>;
const obj = (v: unknown, what: string): R => {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new ConfigError(`${what}: ожидается объект`);
  return v as R;
};
const arr = (v: unknown, what: string): unknown[] => {
  if (!Array.isArray(v)) throw new ConfigError(`${what}: ожидается список`);
  if (v.length > MAX_ITEMS) throw new ConfigError(`${what}: слишком много элементов`);
  return v;
};
const int = (v: unknown, what: string, min = -20000, max = 20000) => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) throw new ConfigError(`${what}: целое число от ${min} до ${max}`);
  return v;
};
const intOrNull = (v: unknown, what: string, min?: number, max?: number) => (v === null || v === undefined ? null : int(v, what, min, max));
const str = (v: unknown, what: string, max = 200) => {
  if (typeof v !== "string" || v.length > max) throw new ConfigError(`${what}: строка до ${max} символов`);
  return v;
};
const strOrNull = (v: unknown, what: string) => (v === null || v === undefined ? null : str(v, what, 64));
const oneOf = <T extends string>(v: unknown, values: readonly T[], what: string): T => {
  if (!values.includes(v as T)) throw new ConfigError(`${what}: недопустимое значение`);
  return v as T;
};
const wall = (v: unknown, what: string) => oneOf(v, WALL_IDS, what);
const bool = (v: unknown) => v === true;

export function parseConfig(raw: unknown): KitchenConfig {
  const c = obj(raw, "Проект");
  if (c.version !== 1) throw new ConfigError("Неизвестная версия проекта");
  const shape = oneOf(c.shape, ["straight", "l_shaped", "u_shaped"] as const, "Форма");
  const walls = arr(c.walls, "Стены").map((w, i) => {
    const o = obj(w, `Стена ${i + 1}`);
    return { id: wall(o.id, "Стена"), length: int(o.length, "Длина стены", 1, 20000) };
  });
  const materials = obj(c.materials, "Материалы");
  const facade = (v: unknown, what: string) => {
    const f = obj(v, what);
    return f.mode === "auto" ? ({ mode: "auto" } as const) : ({ mode: "manual", material: str(f.material, what, 64) } as const);
  };
  const quickRuns: KitchenConfig["quickRuns"] = {};
  for (const [k, v] of Object.entries(obj(c.quickRuns ?? {}, "Длины"))) quickRuns[wall(k, "Стена")] = int(v, "Длина", 0, 20000);

  return {
    version: 1,
    shape,
    walls,
    ceilingHeight: int(c.ceilingHeight, "Потолок", 1000, 6000),
    kitchenHeight: int(c.kitchenHeight, "Высота кухни", 1000, 6000),
    mezzanineHeight: intOrNull(c.mezzanineHeight, "Антресоли", 0, 2000),
    legHeight: int(c.legHeight, "Ножки", 0, 500),
    openings: arr(c.openings, "Проёмы").map((v) => {
      const o = obj(v, "Проём");
      return {
        id: str(o.id, "id", 64),
        kind: oneOf(o.kind, ["window", "door"] as const, "Проём"),
        wall: wall(o.wall, "Стена"),
        x: int(o.x, "Проём"),
        width: int(o.width, "Проём", 1),
        sillHeight: int(o.sillHeight, "Подоконник", 0, 6000),
        height: int(o.height, "Проём", 1, 6000),
        opens: oneOf(o.opens, ["inward", "outward", "sliding", "none", "unknown"] as const, "Открывание"),
      };
    }),
    utilities: arr(c.utilities, "Коммуникации").map((v) => {
      const o = obj(v, "Коммуникация");
      return { id: str(o.id, "id", 64), kind: oneOf(o.kind, ["water", "sewer", "socket", "gas", "vent", "other"] as const, "Тип"), wall: wall(o.wall, "Стена"), x: int(o.x, "x"), z: int(o.z, "z", 0, 6000) };
    }),
    boilers: arr(c.boilers, "Оборудование").map((v) => {
      const o = obj(v, "Оборудование");
      return {
        id: str(o.id, "id", 64),
        kind: oneOf(o.kind, ["boiler", "water_heater", "other"] as const, "Тип"),
        model: str(o.model ?? "", "Модель"),
        wall: wall(o.wall, "Стена"),
        x: int(o.x, "x"),
        width: int(o.width, "Ширина", 1),
        height: int(o.height, "Высота", 1),
        depth: int(o.depth, "Глубина", 1),
        mountHeight: int(o.mountHeight, "Высота установки", 0, 6000),
        clearanceSide: intOrNull(o.clearanceSide, "Отступ", 0, 3000),
        clearanceTop: intOrNull(o.clearanceTop, "Отступ", 0, 3000),
        keepFloorClear: bool(o.keepFloorClear),
        notes: str(o.notes ?? "", "Заметки", 1000),
      };
    }),
    modules: arr(c.modules, "Модули").map((v) => {
      const o = obj(v, "Модуль");
      return {
        id: str(o.id, "id", 64),
        code: str(o.code, "Код", 64),
        wall: wall(o.wall, "Стена"),
        layer: oneOf(o.layer, ["base", "wall", "mezzanine", "tall"] as const, "Ряд"),
        x: int(o.x, "x"),
        width: int(o.width, "Ширина", 1),
        height: intOrNull(o.height, "Высота", 1, 6000),
        ...(o.handing !== undefined ? { handing: oneOf(o.handing, ["left", "right"] as const, "Исполнение") } : {}),
        ...(o.mechanism !== undefined ? { mechanism: strOrNull(o.mechanism, "Механизм") } : {}),
        ...(o.facade !== undefined ? { facade: strOrNull(o.facade, "Фасад") } : {}),
      };
    }),
    appliances: arr(c.appliances, "Техника").map((v) => {
      const o = obj(v, "Техника");
      return {
        id: str(o.id, "id", 64),
        category: oneOf(o.category, ["hob", "oven", "microwave", "hood", "dishwasher", "fridge", "other"] as const, "Категория"),
        model: strOrNull(o.model, "Модель"),
        moduleId: strOrNull(o.moduleId, "Модуль"),
      };
    }),
    materials: {
      carcass: strOrNull(materials.carcass, "Корпус"),
      baseFacade: strOrNull(materials.baseFacade, "Фасад"),
      wallFacade: facade(materials.wallFacade, "Фасад верхних"),
      mezzanineFacade: facade(materials.mezzanineFacade, "Фасад антресолей"),
      countertop: strOrNull(materials.countertop, "Столешница"),
      countertopThickness: int(materials.countertopThickness, "Толщина", 1, 200),
    },
    handle: strOrNull(c.handle, "Ручки"),
    hardwareBrand: strOrNull(c.hardwareBrand, "Фурнитура"),
    wallLayout: oneOf(c.wallLayout, ["match_base", "individual"] as const, "Верхний ряд"),
    mode: oneOf(c.mode, ["quick", "exact"] as const, "Режим"),
    quickRuns,
  };
}
