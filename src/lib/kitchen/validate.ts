import { computeHeights, layerSpan, moduleSpan, moduleType, type Heights } from "./heights";
import type {
  Catalog,
  Issue,
  KitchenConfig,
  Mm,
  ModuleGroup,
  Layer,
  PlacedModule,
  ProductionSettings,
  Wall,
  WallId,
  WidthRule,
} from "./types";

const WALLS_FOR_SHAPE = { straight: 1, l_shaped: 2, u_shaped: 3 } as const;

const LAYERS_FOR_GROUP: Record<ModuleGroup, Layer[]> = {
  base: ["base"],
  wall: ["wall"],
  tall: ["tall"],
  corner: ["base", "wall"],
  mezzanine: ["mezzanine"],
};

/** Something that takes up a rectangle of a wall (looking at the wall). */
interface Box {
  ref: string;
  label: string;
  kind: "module" | "opening" | "boiler" | "corner";
  wall: WallId;
  x0: Mm;
  x1: Mm;
  z0: Mm;
  z1: Mm;
}

const overlap = (a0: Mm, a1: Mm, b0: Mm, b1: Mm) => Math.min(a1, b1) - Math.max(a0, b0);

export function widthAllowed(rule: WidthRule, width: Mm): boolean {
  if (!Number.isInteger(width) || width <= 0) return false;
  switch (rule.mode) {
    case "list":
    case "catalog":
      return rule.widths.includes(width);
    case "range":
      return width >= rule.min && width <= rule.max && (width - rule.min) % rule.step === 0;
  }
}

export function describeWidthRule(rule: WidthRule): string {
  switch (rule.mode) {
    case "list":
      return `только ${rule.widths.join(", ")} мм`;
    case "catalog":
      return rule.widths.length
        ? `по каталогу производителя: ${rule.widths.join(", ")} мм`
        : "по каталогу производителя (размеры ещё не внесены)";
    case "range":
      return `от ${rule.min} до ${rule.max} мм с шагом ${rule.step} мм`;
  }
}

/** Walls in order; a corner joins the end of one wall to the start of the next. */
export function cornersOf(cfg: KitchenConfig): { prev: WallId; next: WallId }[] {
  const ids = cfg.walls.map((w) => w.id);
  const out: { prev: WallId; next: WallId }[] = [];
  for (let i = 0; i + 1 < ids.length; i++) out.push({ prev: ids[i], next: ids[i + 1] });
  return out;
}

function boilerBoxes(cfg: KitchenConfig, h: Heights): Box[] {
  return cfg.boilers.map((b) => {
    const side = b.clearanceSide ?? 0;
    const top = b.clearanceTop ?? 0;
    return {
      ref: b.id,
      label: "техническая зона",
      kind: "boiler" as const,
      wall: b.wall,
      x0: b.x - side,
      x1: b.x + b.width + side,
      z0: b.keepFloorClear ? 0 : b.mountHeight,
      z1: Math.max(b.mountHeight + b.height + top, b.keepFloorClear ? h.wallTop : 0),
    };
  });
}

/**
 * Every check from §5 and §12. The browser runs this for instant feedback;
 * the server runs it again before saving and never trusts the browser's copy.
 */
export function validate(
  cfg: KitchenConfig,
  catalog: Catalog,
  settings: ProductionSettings
): { issues: Issue[]; heights: Heights } {
  const { heights: h, issues } = computeHeights(cfg, catalog, settings);
  const wallById = new Map(cfg.walls.map((w) => [w.id, w]));

  // --- Room ----------------------------------------------------------------
  if (cfg.walls.length !== WALLS_FOR_SHAPE[cfg.shape]) {
    issues.push({
      code: "walls_for_shape",
      severity: "error",
      message: `Для этой формы кухни нужно стен: ${WALLS_FOR_SHAPE[cfg.shape]}.`,
    });
  }
  for (const w of cfg.walls) {
    if (!Number.isInteger(w.length) || w.length <= 0) {
      issues.push({ code: "wall_length", severity: "error", wall: w.id, message: `Укажите длину стены ${w.id}.` });
    }
  }
  if (cfg.kitchenHeight > cfg.ceilingHeight) {
    issues.push({
      code: "kitchen_above_ceiling",
      severity: "error",
      message: `Высота кухни ${cfg.kitchenHeight} мм больше высоты потолка ${cfg.ceilingHeight} мм.`,
      shortage: cfg.kitchenHeight - cfg.ceilingHeight,
    });
  }

  // --- Openings --------------------------------------------------------------
  const openingBoxes: Box[] = [];
  for (const o of cfg.openings) {
    const wall = wallById.get(o.wall);
    const label = o.kind === "window" ? "окно" : "дверь";
    if (!wall) {
      issues.push({ code: "opening_wall", severity: "error", refs: [o.id], message: `${cap(label)} стоит на несуществующей стене ${o.wall}.` });
      continue;
    }
    if (o.x < 0 || o.x + o.width > wall.length) {
      issues.push({
        code: "opening_outside_wall",
        severity: "error",
        wall: o.wall,
        refs: [o.id],
        message: `${cap(label)} выходит за пределы стены ${o.wall}.`,
        shortage: Math.max(-o.x, o.x + o.width - wall.length),
      });
    }
    if (o.sillHeight + o.height > cfg.ceilingHeight) {
      issues.push({ code: "opening_above_ceiling", severity: "error", wall: o.wall, refs: [o.id], message: `${cap(label)} выше потолка.` });
    }
    if (o.opens === "unknown") {
      issues.push({
        code: "opening_direction_unknown",
        severity: "specialist",
        wall: o.wall,
        refs: [o.id],
        message: `Не указано, как открывается ${label} на стене ${o.wall}. Специалист проверит на замере.`,
      });
    }
    openingBoxes.push({ ref: o.id, label, kind: "opening", wall: o.wall, x0: o.x, x1: o.x + o.width, z0: o.sillHeight, z1: o.sillHeight + o.height });
  }
  for (let i = 0; i < openingBoxes.length; i++) {
    for (let j = i + 1; j < openingBoxes.length; j++) {
      const a = openingBoxes[i];
      const b = openingBoxes[j];
      if (a.wall === b.wall && overlap(a.x0, a.x1, b.x0, b.x1) > 0 && overlap(a.z0, a.z1, b.z0, b.z1) > 0) {
        issues.push({ code: "openings_overlap", severity: "error", wall: a.wall, refs: [a.ref, b.ref], message: `Проёмы на стене ${a.wall} пересекаются.` });
      }
    }
  }

  // --- Boiler / technical equipment ------------------------------------------
  const boilers = boilerBoxes(cfg, h);
  for (const b of cfg.boilers) {
    const wall = wallById.get(b.wall);
    if (!wall) continue;
    if (b.x < 0 || b.x + b.width > wall.length) {
      issues.push({ code: "boiler_outside_wall", severity: "error", wall: b.wall, refs: [b.id], message: `Оборудование выходит за пределы стены ${b.wall}.` });
    }
    if (b.mountHeight + b.height > cfg.ceilingHeight) {
      issues.push({ code: "boiler_above_ceiling", severity: "error", wall: b.wall, refs: [b.id], message: "Оборудование не помещается по высоте до потолка." });
    }
    if (b.clearanceSide == null || b.clearanceTop == null) {
      issues.push({
        code: "boiler_clearance_unknown",
        severity: "specialist",
        wall: b.wall,
        refs: [b.id],
        message: "Отступы и зона обслуживания оборудования не заданы. Их определит специалист Molly Home по инструкции производителя.",
      });
    }
    // Never confirm automatically that closing in gas equipment is safe (§4 step 3).
    issues.push({
      code: "boiler_specialist_check",
      severity: "specialist",
      wall: b.wall,
      refs: [b.id],
      message: "Размещение мебели рядом с котлом или бойлером проверяет специалист Molly Home по инструкции производителя и действующим требованиям.",
    });
  }

  // --- Modules ---------------------------------------------------------------
  const moduleBoxes: Box[] = [];
  for (const m of cfg.modules) {
    const type = moduleType(catalog, m.code);
    const wall = wallById.get(m.wall);
    if (!type || !type.active) {
      issues.push({ code: "module_unknown", severity: "error", refs: [m.id], message: `Модуля «${m.code}» нет в каталоге.` });
      continue;
    }
    if (!wall) {
      issues.push({ code: "module_wall", severity: "error", refs: [m.id], message: `«${type.name}» стоит на несуществующей стене ${m.wall}.` });
      continue;
    }
    if (!LAYERS_FOR_GROUP[type.group].includes(m.layer)) {
      issues.push({ code: "module_layer", severity: "error", wall: m.wall, refs: [m.id], message: `«${type.name}» нельзя поставить в этот ряд.` });
    }
    if (!widthAllowed(type.width, m.width)) {
      const noSizes = type.width.mode === "catalog" && type.width.widths.length === 0;
      issues.push({
        code: noSizes ? "module_width_catalog_missing" : "module_width",
        severity: noSizes ? "specialist" : "error",
        wall: m.wall,
        refs: [m.id],
        message: `«${type.name}» ${m.width} мм: допустимая ширина ${describeWidthRule(type.width)}.`,
      });
    }
    if (m.layer === "wall" && m.height != null && m.height !== h.wallRow) {
      issues.push({
        code: "wall_row_height",
        severity: "error",
        wall: m.wall,
        refs: [m.id],
        message: `Основной верхний ряд — фиксированная высота ${h.wallRow} мм.`,
      });
    }
    if (m.x < 0 || m.x + m.width > wall.length) {
      issues.push({
        code: "module_outside_wall",
        severity: "error",
        wall: m.wall,
        refs: [m.id],
        message: `«${type.name}» выходит за пределы стены ${m.wall}.`,
        shortage: Math.max(-m.x, m.x + m.width - wall.length),
      });
    }
    if (type.role === "corner" && m.mechanism) {
      const mech = catalog.hardwareItems.find((x) => x.code === m.mechanism);
      if (!mech || !type.compatibleHardware?.includes(m.mechanism)) {
        issues.push({ code: "corner_mechanism", severity: "error", wall: m.wall, refs: [m.id], message: `Механизм не подходит к модулю «${type.name}».` });
      }
    }
    const [z0, z1] = moduleSpan(m, h);
    moduleBoxes.push({ ref: m.id, label: type.name, kind: "module", wall: m.wall, x0: m.x, x1: m.x + m.width, z0, z1 });
  }

  // Corners: the module on one wall reaches into the other wall's first metres.
  const cornerBoxes = cornerZones(cfg, catalog, settings, h, issues);

  // Collisions between modules, and with openings, boilers and corner zones.
  const obstacles = [...openingBoxes, ...boilers, ...cornerBoxes];
  for (let i = 0; i < moduleBoxes.length; i++) {
    const a = moduleBoxes[i];
    for (let j = i + 1; j < moduleBoxes.length; j++) {
      const b = moduleBoxes[j];
      if (a.wall !== b.wall) continue;
      const dx = overlap(a.x0, a.x1, b.x0, b.x1);
      if (dx > 0 && overlap(a.z0, a.z1, b.z0, b.z1) > 0) {
        issues.push({
          code: "modules_overlap",
          severity: "error",
          wall: a.wall,
          refs: [a.ref, b.ref],
          shortage: dx,
          message: `«${a.label}» и «${b.label}» на стене ${a.wall} накладываются на ${dx} мм.`,
        });
      }
    }
    for (const o of obstacles) {
      if (a.wall !== o.wall) continue;
      if (o.kind === "corner" && o.ref.endsWith(`:${a.ref}`)) continue;
      const dx = overlap(a.x0, a.x1, o.x0, o.x1);
      if (dx <= 0 || overlap(a.z0, a.z1, o.z0, o.z1) <= 0) continue;
      const what = o.kind === "boiler" ? "boiler_zone_conflict" : o.kind === "corner" ? "corner_conflict" : o.label === "окно" ? "window_conflict" : "door_conflict";
      const text =
        o.kind === "boiler"
          ? `занимает техническую зону оборудования на ${dx} мм`
          : o.kind === "corner"
            ? `заходит в угловую зону на ${dx} мм`
            : o.label === "окно"
              ? `перекрывает окно на ${dx} мм`
              : `перекрывает дверь на ${dx} мм`;
      issues.push({ code: what, severity: "error", wall: a.wall, refs: [a.ref, o.ref], shortage: dx, message: `«${a.label}» ${text}.` });
    }
  }

  // Window: the countertop must stay under the sill, and an inward sash must clear the tap.
  for (const o of cfg.openings) {
    if (o.kind !== "window") continue;
    const under = moduleBoxes.filter((b) => b.wall === o.wall && b.z0 === 0 && b.z1 === h.worktop && overlap(b.x0, b.x1, o.x, o.x + o.width) > 0);
    if (under.length === 0) continue;
    if (h.worktop > o.sillHeight) {
      issues.push({
        code: "worktop_above_sill",
        severity: "error",
        wall: o.wall,
        refs: [o.id],
        shortage: h.worktop - o.sillHeight,
        message: `Столешница (${h.worktop} мм) выше подоконника (${o.sillHeight} мм) на ${h.worktop - o.sillHeight} мм.`,
      });
    }
    if (o.opens === "inward") {
      issues.push({
        code: "window_sash_clearance",
        severity: "specialist",
        wall: o.wall,
        refs: [o.id],
        message: "Окно открывается внутрь над столешницей: специалист проверит, что створка не задевает смеситель и фартук.",
      });
    }
  }

  // Total length per wall at floor level: modules, technical zones, corners, doors.
  for (const w of cfg.walls) {
    const floor = [...moduleBoxes, ...boilers, ...cornerBoxes, ...openingBoxes].filter((b) => b.wall === w.id && b.z0 === 0);
    const used = unionLength(floor.map((b) => [Math.max(0, b.x0), b.x1] as [Mm, Mm]));
    const required = floor.reduce((s, b) => s + (b.x1 - b.x0), 0);
    const need = Math.max(used, required);
    if (need > w.length) {
      issues.push({
        code: "wall_overflow",
        severity: "error",
        wall: w.id,
        refs: floor.map((b) => b.ref),
        shortage: need - w.length,
        message: `На стене ${w.id} (${w.length} мм) не хватает ${need - w.length} мм: измените состав или ширину модулей.`,
      });
    }
  }

  // --- Heights ---------------------------------------------------------------
  const minLower = settings.minLowerHeightWithDishwasher.value;
  if (h.hasDishwasher && minLower != null && h.lower < minLower) {
    issues.push({
      code: "lower_height_dishwasher",
      severity: "error",
      shortage: minLower - h.lower,
      message: `С посудомоечной машиной высота нижней части без столешницы должна быть не меньше ${minLower} мм, сейчас ${h.lower} мм. Увеличьте ножки на ${minLower - h.lower} мм.`,
    });
  }
  if (cfg.mezzanineHeight != null) {
    const min = settings.mezzanineMinHeight.value;
    if (min != null && cfg.mezzanineHeight < min) {
      issues.push({
        code: "mezzanine_height",
        severity: "error",
        shortage: min - cfg.mezzanineHeight,
        message: `Антресоли — от ${min} мм, сейчас ${cfg.mezzanineHeight} мм.`,
      });
    }
  }
  if (h.wallBottom <= h.worktop && cfg.modules.some((m) => m.layer === "wall")) {
    issues.push({
      code: "wall_row_too_low",
      severity: "error",
      shortage: h.worktop - h.wallBottom,
      message: "Верхние шкафы опускаются до столешницы: уменьшите антресоли или увеличьте высоту кухни.",
    });
  }

  // --- Materials, handles, hardware -------------------------------------------
  validateMaterials(cfg, catalog, issues);

  // --- Appliances --------------------------------------------------------------
  validateAppliances(cfg, catalog, issues);

  return { issues, heights: h };
}

function cornerZones(cfg: KitchenConfig, catalog: Catalog, settings: ProductionSettings, h: Heights, issues: Issue[]): Box[] {
  const boxes: Box[] = [];
  const baseDepth = settings.baseDepth.value ?? 0;
  const wallDepth = settings.wallDepth.value ?? 0;
  const filler = settings.cornerFiller.value ?? 0;
  const len = (id: WallId) => cfg.walls.find((w) => w.id === id)?.length ?? 0;

  for (const { prev, next } of cornersOf(cfg)) {
    for (const layer of ["base", "wall"] as const) {
      const depth = layer === "base" ? baseDepth : wallDepth;
      const nearPrev = cfg.modules.filter((m) => m.wall === prev && sameBand(m.layer, layer) && m.x + m.width > len(prev) - depth);
      const nearNext = cfg.modules.filter((m) => m.wall === next && sameBand(m.layer, layer) && m.x < depth);
      const isCorner = (m: PlacedModule) => moduleType(catalog, m.code)?.role === "corner";
      const owner = [...nearPrev, ...nearNext].find(isCorner);
      const [z0, z1] = layerSpan(layer, h);
      if (owner) {
        // The other wall loses the owner's depth plus the filler strip.
        const reach = depth + filler;
        if (owner.wall === prev) {
          boxes.push({ ref: `corner:${prev}${next}:${owner.id}`, label: "угол", kind: "corner", wall: next, x0: 0, x1: reach, z0, z1 });
        } else {
          boxes.push({ ref: `corner:${prev}${next}:${owner.id}`, label: "угол", kind: "corner", wall: prev, x0: len(prev) - reach, x1: len(prev), z0, z1 });
        }
      } else if (nearPrev.length && nearNext.length) {
        issues.push({
          code: "corner_missing",
          severity: "error",
          refs: [...nearPrev, ...nearNext].map((m) => m.id),
          message: `В углу между стенами ${prev} и ${next} модули сталкиваются: поставьте угловой модуль или отодвиньте модули от угла.`,
        });
      }
    }
  }
  return boxes;
}

/** Tall units share the floor band with base units and the upper band with wall units. */
function sameBand(layer: Layer, band: "base" | "wall") {
  return layer === band || layer === "tall";
}

function validateMaterials(cfg: KitchenConfig, catalog: Catalog, issues: Issue[]) {
  const find = (code: string | null, kind: "carcass" | "facade" | "countertop") =>
    code ? catalog.materials.find((m) => m.code === code && m.kind === kind && m.active) : undefined;
  const mats = cfg.materials;

  if (!find(mats.carcass, "carcass")) {
    issues.push({ code: "carcass_missing", severity: "error", message: "Выберите материал корпуса." });
  }
  if (!find(mats.baseFacade, "facade")) {
    issues.push({ code: "base_facade_missing", severity: "error", message: "Выберите фасады нижних модулей." });
  }
  for (const [label, choice] of [
    ["верхних модулей", mats.wallFacade],
    ["антресолей", mats.mezzanineFacade],
  ] as const) {
    if (choice.mode === "manual" && !find(choice.material, "facade")) {
      issues.push({ code: "facade_unknown", severity: "error", message: `Фасад ${label} не из утверждённой палитры.` });
    }
  }
  for (const m of cfg.modules) {
    if (m.layer !== "tall") continue;
    if (!m.facade) {
      issues.push({ code: "tall_facade_missing", severity: "warning", refs: [m.id], message: "Выберите фасад пенала." });
    } else if (!find(m.facade, "facade")) {
      issues.push({ code: "facade_unknown", severity: "error", refs: [m.id], message: "Фасад пенала не из утверждённой палитры." });
    }
  }
  if (!find(mats.countertop, "countertop")) {
    issues.push({ code: "countertop_missing", severity: "warning", message: "Выберите столешницу." });
  }
  if (!cfg.handle || !catalog.handles.some((x) => x.code === cfg.handle && x.active)) {
    issues.push({ code: "handle_missing", severity: "warning", message: "Выберите ручки или профиль." });
  }
  if (!cfg.hardwareBrand || !catalog.hardwareBrands.some((b) => b.code === cfg.hardwareBrand && b.active)) {
    issues.push({ code: "hardware_missing", severity: "error", message: "Выберите фурнитуру." });
  }
}

const APPLIANCE_ROLES: Record<string, string[]> = {
  hob: ["hob"],
  oven: ["oven", "oven_microwave"],
  microwave: ["microwave", "oven_microwave"],
  hood: ["hood", "hob"],
  dishwasher: ["dishwasher"],
  fridge: ["fridge"],
  other: ["plain", "custom", "technical", "fridge"],
};

function validateAppliances(cfg: KitchenConfig, catalog: Catalog, issues: Issue[]) {
  for (const a of cfg.appliances) {
    if (!a.moduleId) {
      issues.push({ code: "appliance_unplaced", severity: "warning", refs: [a.id], message: "Выберите на схеме, где будет стоять техника." });
      continue;
    }
    const m = cfg.modules.find((x) => x.id === a.moduleId);
    const type = m ? moduleType(catalog, m.code) : null;
    if (!m || !type) {
      issues.push({ code: "appliance_module_missing", severity: "error", refs: [a.id], message: "Модуль для техники удалён: выберите место заново." });
      continue;
    }
    if (!APPLIANCE_ROLES[a.category]?.includes(type.role)) {
      issues.push({ code: "appliance_wrong_module", severity: "error", refs: [a.id, m.id], message: `«${type.name}» не подходит для этой техники.` });
      continue;
    }
    const model = a.model ? catalog.appliances.find((x) => x.code === a.model) : null;
    if (!model) {
      issues.push({
        code: "appliance_model_unknown",
        severity: "specialist",
        refs: [a.id],
        message: "Модель техники не выбрана: размещение предварительное, размеры ниши проверит специалист.",
      });
      continue;
    }
    if (type.niche) {
      const tooBig = (["width", "height", "depth"] as const).filter((k) => model[k] > type.niche![k]);
      if (tooBig.length) {
        issues.push({ code: "appliance_niche", severity: "error", refs: [a.id, m.id], message: `${model.name} не помещается в нишу модуля «${type.name}».` });
      }
    }
  }
}

function unionLength(ranges: [Mm, Mm][]): Mm {
  const sorted = ranges.filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
  let total = 0;
  let cur: [Mm, Mm] | null = null;
  for (const r of sorted) {
    if (!cur || r[0] > cur[1]) {
      if (cur) total += cur[1] - cur[0];
      cur = [r[0], r[1]];
    } else cur[1] = Math.max(cur[1], r[1]);
  }
  if (cur) total += cur[1] - cur[0];
  return total;
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function hasBlockingIssues(issues: Issue[]) {
  return issues.some((i) => i.severity === "error");
}

export type { Wall };
