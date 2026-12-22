// A renderer-neutral description of the kitchen: boxes with a wall, a
// position along it (x), a height above the floor (z), sizes and a colour.
// The 2D drawing reads this today; a Three.js view can read the same boxes
// later (§11) without touching the rules or the estimate.

import { layerSpan, moduleSpan, moduleType, type Heights } from "./heights";
import type { ResolvedMaterials } from "./resolve";
import type { Catalog, Issue, KitchenConfig, Layer, Mm, WallId } from "./types";

export type SceneKind = "module" | "boiler" | "window" | "door" | "countertop" | "apron" | "sink" | "appliance" | "utility";

export interface SceneBox {
  id: string;
  kind: SceneKind;
  wall: WallId;
  layer?: Layer;
  x: Mm;
  width: Mm;
  z: Mm;
  height: Mm;
  depth: Mm;
  /** Facade colour (or element colour). */
  color: string;
  /** Carcass colour, for the edges of cabinets. */
  edge?: string;
  label: string;
  role?: string;
  conflict: boolean;
  /** Preliminary: shown dashed (appliance without a model, unknown clearances). */
  tentative?: boolean;
}

const APPLIANCE_COLOR = "#1E1E1E";

export function buildScene(cfg: KitchenConfig, catalog: Catalog, h: Heights, mats: ResolvedMaterials, issues: Issue[], baseDepth: Mm, wallDepth: Mm): SceneBox[] {
  const conflicted = new Set(issues.filter((i) => i.severity === "error").flatMap((i) => i.refs ?? []));
  const out: SceneBox[] = [];

  for (const o of cfg.openings) {
    out.push({ id: o.id, kind: o.kind, wall: o.wall, x: o.x, width: o.width, z: o.sillHeight, height: o.height, depth: 0, color: o.kind === "window" ? "#DCEBF7" : "#EFE9E1", label: o.kind === "window" ? "Окно" : "Дверь", conflict: conflicted.has(o.id) });
  }
  for (const b of cfg.boilers) {
    out.push({ id: b.id, kind: "boiler", wall: b.wall, x: b.x, width: b.width, z: b.mountHeight, height: b.height, depth: b.depth, color: "#E9D8C8", label: b.model || "Бойлер", conflict: conflicted.has(b.id), tentative: b.clearanceSide == null });
  }

  const carcass = mats.carcass.material?.hex ?? "#DDDDDD";
  for (const m of cfg.modules) {
    const type = moduleType(catalog, m.code);
    const [z0, z1] = moduleSpan(m, h);
    const facade = {
      base: mats.baseFacade.material?.hex,
      wall: mats.wallFacade.material?.hex,
      mezzanine: mats.mezzanineFacade.material?.hex,
      tall: mats.tallFacades[m.id]?.material?.hex,
    }[m.layer];
    // Base boxes stop under the countertop; the countertop is its own box.
    const top = m.layer === "base" ? h.lower : z1;
    out.push({
      id: m.id,
      kind: "module",
      wall: m.wall,
      layer: m.layer,
      x: m.x,
      width: m.width,
      z: m.layer === "base" || m.layer === "tall" ? Math.min(h.legs, top) : z0,
      height: top - (m.layer === "base" || m.layer === "tall" ? h.legs : z0),
      depth: type?.depth ?? (m.layer === "wall" || m.layer === "mezzanine" ? wallDepth : baseDepth),
      color: facade ?? "#FFFFFF",
      edge: carcass,
      label: type?.name ?? m.code,
      role: type?.role,
      conflict: conflicted.has(m.id),
    });
    if (type?.role === "sink") {
      out.push({ id: `${m.id}:sink`, kind: "sink", wall: m.wall, x: m.x + 50, width: Math.max(0, m.width - 100), z: h.worktop - 1, height: 1, depth: baseDepth - 120, color: "#1E1E1E", label: "Мойка", conflict: false });
    }
  }

  // Countertop and apron along every run of base modules.
  const ct = mats.countertop.material?.hex ?? "#E6E1D8";
  for (const w of cfg.walls) {
    const base = cfg.modules.filter((m) => m.wall === w.id && m.layer === "base").sort((a, b) => a.x - b.x);
    for (const run of runs(base.map((m) => [m.x, m.x + m.width]))) {
      out.push({ id: `ct:${w.id}:${run[0]}`, kind: "countertop", wall: w.id, x: run[0], width: run[1] - run[0], z: h.lower, height: cfg.materials.countertopThickness, depth: baseDepth + 40, color: ct, label: "Столешница", conflict: false });
      const [wb] = layerSpan("wall", h);
      out.push({ id: `ap:${w.id}:${run[0]}`, kind: "apron", wall: w.id, x: run[0], width: run[1] - run[0], z: h.worktop, height: Math.max(0, wb - h.worktop), depth: 10, color: ct, label: "Фартук", conflict: false });
    }
  }

  for (const a of cfg.appliances) {
    const m = cfg.modules.find((x) => x.id === a.moduleId);
    if (!m) continue;
    const model = a.model ? catalog.appliances.find((x) => x.code === a.model) : null;
    const tentative = !model;
    const w = model?.width ?? Math.min(m.width, 600);
    const x = m.x + (m.width - w) / 2;
    const box = (z: Mm, height: Mm, label: string): SceneBox => ({ id: a.id, kind: "appliance", wall: m.wall, x, width: w, z, height, depth: 20, color: APPLIANCE_COLOR, label, conflict: conflicted.has(a.id), tentative, role: a.category });
    if (a.category === "hob") out.push(box(h.worktop, 10, "Варочная панель"));
    else if (a.category === "hood") out.push(box(Math.max(h.worktop + 650, layerSpan("wall", h)[0] - 300), 300, "Вытяжка"));
    else if (a.category === "oven") out.push(box(h.legs + 700, 600, "Духовка"));
    else if (a.category === "microwave") out.push(box(h.legs + 1320, 380, "Микроволновка"));
    else if (a.category === "dishwasher") out.push(box(h.legs, h.carcass, "ПММ"));
    else if (a.category === "fridge") out.push(box(h.legs, Math.min(1800, h.wallTop - h.legs), "Холодильник"));
  }

  for (const u of cfg.utilities) {
    out.push({ id: u.id, kind: "utility", wall: u.wall, x: u.x, width: 0, z: u.z, height: 0, depth: 0, color: u.kind === "water" ? "#2E6DA4" : u.kind === "gas" ? "#C77700" : "#555555", label: u.kind, conflict: false });
  }
  return out;
}

function runs(ranges: [Mm, Mm][]): [Mm, Mm][] {
  const out: [Mm, Mm][] = [];
  for (const r of ranges) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}
