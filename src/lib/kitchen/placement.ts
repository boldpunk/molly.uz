// Helpers the constructor uses to place modules. They only suggest
// positions; whether the result is allowed is always decided by validate().

import { layerSpan, moduleSpan, moduleType, type Heights } from "./heights";
import { cornersOf } from "./validate";
import type { Catalog, KitchenConfig, Layer, Mm, ModuleType, PlacedModule, ProductionSettings, WallId } from "./types";

let counter = 0;
export function newId(prefix = "m") {
  counter = (counter + 1) % 1e6;
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}`;
}

/** Occupied [from, to] ranges on a wall within a layer's height band. */
export function occupied(cfg: KitchenConfig, catalog: Catalog, settings: ProductionSettings, h: Heights, wall: WallId, layer: Layer, ignoreId?: string): [Mm, Mm][] {
  const [z0, z1] = layerSpan(layer, h);
  const hits = (a0: Mm, a1: Mm) => Math.min(a1, z1) - Math.max(a0, z0) > 0;
  const out: [Mm, Mm][] = [];
  for (const m of cfg.modules) {
    if (m.wall !== wall || m.id === ignoreId) continue;
    const [a, b] = moduleSpan(m, h);
    if (hits(a, b)) out.push([m.x, m.x + m.width]);
  }
  for (const b of cfg.boilers) {
    if (b.wall !== wall) continue;
    const side = b.clearanceSide ?? 0;
    const top = b.mountHeight + b.height + (b.clearanceTop ?? 0);
    if (hits(b.keepFloorClear ? 0 : b.mountHeight, b.keepFloorClear ? Math.max(top, h.wallTop) : top)) out.push([b.x - side, b.x + b.width + side]);
  }
  for (const o of cfg.openings) {
    if (o.wall === wall && hits(o.sillHeight, o.sillHeight + o.height)) out.push([o.x, o.x + o.width]);
  }
  // Space a corner module on the neighbouring wall takes from this one.
  const depth = (layer === "wall" || layer === "mezzanine" ? settings.wallDepth.value : settings.baseDepth.value) ?? 0;
  const reach = depth + (settings.cornerFiller.value ?? 0);
  const len = cfg.walls.find((w) => w.id === wall)?.length ?? 0;
  for (const { prev, next } of cornersOf(cfg)) {
    const owner = (w: WallId) => cfg.modules.some((m) => m.wall === w && m.id !== ignoreId && moduleType(catalog, m.code)?.role === "corner" && hits(...moduleSpan(m, h)));
    if (wall === next && owner(prev)) out.push([0, reach]);
    if (wall === prev && owner(next)) out.push([len - reach, len]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** Leftmost gap on the wall that fits `width`, or null when there is no room left. */
export function firstFreeX(cfg: KitchenConfig, catalog: Catalog, settings: ProductionSettings, h: Heights, wall: WallId, layer: Layer, width: Mm, ignoreId?: string): Mm | null {
  const len = cfg.walls.find((w) => w.id === wall)?.length ?? 0;
  let x = 0;
  for (const [a, b] of occupied(cfg, catalog, settings, h, wall, layer, ignoreId)) {
    if (a - x >= width) return x;
    x = Math.max(x, b);
  }
  return x + width <= len ? x : null;
}

/** Widest free gap on the wall for a layer, to tell the client what still fits. */
export function widestGap(cfg: KitchenConfig, catalog: Catalog, settings: ProductionSettings, h: Heights, wall: WallId, layer: Layer): Mm {
  const len = cfg.walls.find((w) => w.id === wall)?.length ?? 0;
  let x = 0;
  let best = 0;
  for (const [a, b] of occupied(cfg, catalog, settings, h, wall, layer)) {
    best = Math.max(best, Math.min(a, len) - x);
    x = Math.max(x, b);
  }
  return Math.max(0, best, len - x);
}

export function defaultWidth(type: ModuleType): Mm | null {
  if (type.defaultWidth) return type.defaultWidth;
  if (type.width.mode === "range") return type.width.min;
  return type.width.widths[0] ?? null;
}

/** Widths to offer in a picker for a module type. */
export function widthChoices(type: ModuleType): Mm[] {
  if (type.width.mode !== "range") return type.width.widths;
  const out: Mm[] = [];
  for (let w = type.width.min; w <= type.width.max; w += type.width.step) out.push(w);
  return out;
}

export function layerFor(type: ModuleType, preferWall = false): Layer {
  switch (type.group) {
    case "base":
      return "base";
    case "wall":
      return "wall";
    case "tall":
      return "tall";
    case "mezzanine":
      return "mezzanine";
    case "corner":
      return preferWall || type.depth <= 350 ? "wall" : "base";
  }
}

/** Centre a module (the sink) on the window of its wall, if there is one. */
export function centreOnWindow(cfg: KitchenConfig, moduleId: string): KitchenConfig {
  const m = cfg.modules.find((x) => x.id === moduleId);
  const win = m && cfg.openings.find((o) => o.kind === "window" && o.wall === m.wall);
  if (!m || !win) return cfg;
  const x = Math.round(win.x + win.width / 2 - m.width / 2);
  return { ...cfg, modules: cfg.modules.map((x0) => (x0.id === moduleId ? { ...x0, x } : x0)) };
}

/**
 * "Симметрично с нижними": an upper cabinet over every base module, the same
 * width, skipping anything that would cover a window or the boiler zone.
 * Over the hob it uses the hood cabinet, over the sink the dish drainer when
 * that width is allowed.
 */
export function mirrorBaseToWall(cfg: KitchenConfig, catalog: Catalog, settings: ProductionSettings, h: Heights): KitchenConfig {
  const pick = (role: string) => catalog.modules.find((t) => t.active && t.group === "wall" && t.role === role);
  const plain = catalog.modules.find((t) => t.active && t.code === "wall-door-2") ?? pick("plain");
  if (!plain) return cfg;
  const kept = cfg.modules.filter((m) => m.layer !== "wall");
  const next: KitchenConfig = { ...cfg, modules: kept, wallLayout: "match_base" };
  const added: PlacedModule[] = [];
  for (const m of kept) {
    if (m.layer !== "base") continue;
    const role = moduleType(catalog, m.code)?.role;
    const special = role === "hob" ? pick("hood") : role === "sink" ? pick("dish_drainer") : undefined;
    const type = special && widthOk(special, m.width) ? special : plain;
    if (!widthOk(type, m.width)) continue;
    const blocked = occupied({ ...next, modules: [...kept, ...added] }, catalog, settings, h, m.wall, "wall").some(([a, b]) => Math.min(b, m.x + m.width) - Math.max(a, m.x) > 0);
    if (blocked) continue;
    added.push({ id: newId("w"), code: type.code, wall: m.wall, layer: "wall", x: m.x, width: m.width, height: null });
  }
  return { ...next, modules: [...kept, ...added] };
}

function widthOk(t: ModuleType, w: Mm) {
  return t.width.mode === "range" ? w >= t.width.min && w <= t.width.max && (w - t.width.min) % t.width.step === 0 : t.width.widths.includes(w);
}

/** Empty project for a shape, with standard sizes the client then edits. */
export function emptyProject(shape: KitchenConfig["shape"], settings: ProductionSettings): KitchenConfig {
  const ids: WallId[] = shape === "straight" ? ["A"] : shape === "l_shaped" ? ["A", "B"] : ["A", "B", "C"];
  return {
    version: 1,
    shape,
    walls: ids.map((id) => ({ id, length: 3000 })),
    ceilingHeight: 2700,
    kitchenHeight: 2700,
    mezzanineHeight: null,
    legHeight: settings.standardLegs.value ?? 100,
    openings: [],
    utilities: [],
    boilers: [],
    modules: [],
    appliances: [],
    materials: { carcass: null, baseFacade: null, wallFacade: { mode: "auto" }, mezzanineFacade: { mode: "auto" }, countertop: null, countertopThickness: 38 },
    handle: null,
    hardwareBrand: null,
    wallLayout: "match_base",
    mode: "quick",
    quickRuns: {},
  };
}

/** Change the shape, keeping what still applies to the walls that remain. */
export function reshape(cfg: KitchenConfig, shape: KitchenConfig["shape"]): KitchenConfig {
  const ids: WallId[] = shape === "straight" ? ["A"] : shape === "l_shaped" ? ["A", "B"] : ["A", "B", "C"];
  const keep = <T extends { wall: WallId }>(xs: T[]) => xs.filter((x) => ids.includes(x.wall));
  const modules = keep(cfg.modules);
  return {
    ...cfg,
    shape,
    walls: ids.map((id) => cfg.walls.find((w) => w.id === id) ?? { id, length: 3000 }),
    openings: keep(cfg.openings),
    utilities: keep(cfg.utilities),
    boilers: keep(cfg.boilers),
    modules,
    appliances: cfg.appliances.map((a) => (a.moduleId && !modules.some((m) => m.id === a.moduleId) ? { ...a, moduleId: null } : a)),
  };
}
