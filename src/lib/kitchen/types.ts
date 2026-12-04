// Kitchen constructor domain types.
//
// Every length is an integer number of millimetres and every amount of money
// is an integer number of so'm. Nothing here knows about React or the
// database: the same types are used by the browser (instant feedback), the
// server (the authoritative re-check before anything is saved), the PDF and,
// later, a 3D view.

/** Integer millimetres. */
export type Mm = number;
/** Integer so'm. */
export type Sum = number;

// ---------------------------------------------------------------------------
// Catalog (comes from the database, edited in the admin panel)
// ---------------------------------------------------------------------------

/**
 * A value Molly Home may not have signed off yet (spec §16). `value: null`
 * means "not set": the engine never invents a substitute, it reports that a
 * manager has to decide instead.
 */
export interface Pending<T> {
  value: T | null;
  approved: boolean;
}

export type ModuleGroup = "base" | "wall" | "tall" | "corner" | "mezzanine";

/** Which vertical band of the wall a module occupies. */
export type Layer = "base" | "wall" | "mezzanine" | "tall";

export type WidthRule =
  /** Only the listed widths (sink module: 600/700/800/900). */
  | { mode: "list"; widths: Mm[] }
  /** Any width in a range on a step (individual sizes "if the type allows"). */
  | { mode: "range"; min: Mm; max: Mm; step: Mm }
  /** Sizes come from the mechanism maker's catalog; the list may still be empty. */
  | { mode: "catalog"; widths: Mm[] };

export interface ModuleType {
  code: string;
  group: ModuleGroup;
  name: string;
  description: string;
  imageUrl: string | null;
  width: WidthRule;
  defaultWidth: Mm | null;
  /** Null = inherits the standard height for its layer from the settings. */
  height: Mm | null;
  depth: Mm;
  /** What the module is for, used by the checks (sink, hob, dishwasher…). */
  role: ModuleRole;
  /** Corner modules: how far it reaches along the adjacent wall. */
  cornerReach?: Mm | null;
  /** Mechanism codes that can go inside (Magic Corner, carousel…). */
  compatibleHardware?: string[];
  /** Inner niche, for appliance fit checks. */
  niche?: { width: Mm; height: Mm; depth: Mm } | null;
  /** False until Molly Home confirms the entry (§16 q.12). */
  approved: boolean;
  active: boolean;
}

export type ModuleRole =
  | "plain"
  | "sink"
  | "hob"
  | "dishwasher"
  | "dish_drainer"
  | "hood"
  | "oven"
  | "microwave"
  | "oven_microwave"
  | "fridge"
  | "corner"
  | "technical"
  | "custom";

export type MaterialKind = "carcass" | "facade" | "countertop";

export interface Material {
  code: string;
  kind: MaterialKind;
  name: string;
  hex: string;
  imageUrl: string | null;
  active: boolean;
}

export interface HardwareBrand {
  code: string;
  name: string;
  active: boolean;
  /** Approved logo uploaded in the admin panel. */
  logoUrl?: string | null;
}

export interface HardwareItem {
  code: string;
  brand: string;
  name: string;
  /** Mechanisms the client buys themselves: shown, never priced. */
  customerSupplied: boolean;
  active: boolean;
}

export type ApplianceCategory =
  | "hob"
  | "oven"
  | "microwave"
  | "hood"
  | "dishwasher"
  | "fridge"
  | "other";

export interface ApplianceModel {
  code: string;
  category: ApplianceCategory;
  name: string;
  width: Mm;
  height: Mm;
  depth: Mm;
}

export interface HandleType {
  code: string;
  name: string;
  active: boolean;
}

export interface Catalog {
  modules: ModuleType[];
  materials: Material[];
  hardwareBrands: HardwareBrand[];
  hardwareItems: HardwareItem[];
  appliances: ApplianceModel[];
  handles: HandleType[];
}

/** Production standards (§5). Edited in the admin panel, not in code. */
export interface ProductionSettings {
  /** Base carcass when the kitchen has a dishwasher (710). */
  baseCarcassWithDishwasher: Pending<Mm>;
  /** Base carcass without a dishwasher — §16 q.11, not approved yet. */
  baseCarcassWithoutDishwasher: Pending<Mm>;
  standardLegs: Pending<Mm>;
  legAdjustment: Pending<Mm>;
  /** Minimum height of the lower part without the countertop (830). */
  minLowerHeightWithDishwasher: Pending<Mm>;
  wallRowHeight: Pending<Mm>;
  mezzanineMinHeight: Pending<Mm>;
  baseDepth: Pending<Mm>;
  wallDepth: Pending<Mm>;
  /** Filler strip at a corner, per side. */
  cornerFiller: Pending<Mm>;
  /** Boiler service clearances — §16 q.1, set by a specialist. */
  boilerClearanceSide: Pending<Mm>;
  boilerClearanceTop: Pending<Mm>;
}

// ---------------------------------------------------------------------------
// Prices (one immutable version per estimate)
// ---------------------------------------------------------------------------

export type HeightRounding = "ceil" | "floor" | "proportional";

export interface PriceRules {
  versionId: string;
  versionLabel: string;
  /** Quick mode: price per running metre by kitchen height (§5). */
  linear: {
    baseHeight: Pending<Mm>;
    basePricePerMetre: Pending<Sum>;
    stepHeight: Pending<Mm>;
    stepPrice: Pending<Sum>;
    /** §16 q.9. */
    rounding: Pending<HeightRounding>;
    /** §16 q.8: price per metre below the base height. Null = manager decides. */
    belowBasePricePerMetre: Pending<Sum>;
    /** §16 q.10: does the running-metre price also cover these groups? */
    appliesToTall: Pending<boolean>;
    appliesToMezzanine: Pending<boolean>;
    appliesToCorner: Pending<boolean>;
  };
  countertop: {
    pieceLength: Pending<Mm>;
    piecePrice: Pending<Sum>;
  };
  apron: {
    unit: Pending<"set" | "metre" | "sqm">;
    price: Pending<Sum>;
  };
  /** Exact mode: price per module code, optionally per width. */
  modules: Record<string, { perWidth?: Record<string, Sum>; flat?: Sum; approved: boolean }>;
  /** Exact mode: surcharge per hardware brand per module (fronts/drawers). */
  hardware: Record<string, { perModule: Sum; approved: boolean }>;
  /** Exact mode: handle/profile price per running metre of facade. */
  handles: Record<string, { perMetre: Sum; approved: boolean }>;
}

// ---------------------------------------------------------------------------
// The client's project
// ---------------------------------------------------------------------------

export type KitchenShape = "straight" | "l_shaped" | "u_shaped";
export type WallId = "A" | "B" | "C";

export interface Wall {
  id: WallId;
  length: Mm;
}

export type OpeningKind = "window" | "door";

export interface Opening {
  id: string;
  kind: OpeningKind;
  wall: WallId;
  /** Distance from the wall's left end (looking at the wall) to the opening. */
  x: Mm;
  width: Mm;
  /** Window: sill height from the floor. Door: 0. */
  sillHeight: Mm;
  height: Mm;
  /** Which way the sash or leaf opens. */
  opens: "inward" | "outward" | "sliding" | "none" | "unknown";
}

export type UtilityKind = "water" | "sewer" | "socket" | "gas" | "vent" | "other";

export interface Utility {
  id: string;
  kind: UtilityKind;
  wall: WallId;
  x: Mm;
  z: Mm;
}

export interface BoilerZone {
  id: string;
  kind: "boiler" | "water_heater" | "other";
  model: string;
  wall: WallId;
  x: Mm;
  width: Mm;
  height: Mm;
  depth: Mm;
  /** Height of the unit's bottom edge above the floor. */
  mountHeight: Mm;
  /** Clearances from the specialist; null = not decided yet. */
  clearanceSide: Mm | null;
  clearanceTop: Mm | null;
  /** True: nothing may stand under it either (the §6 test project). */
  keepFloorClear: boolean;
  /** Free text: pipes, ventilation, service access. */
  notes: string;
}

export interface PlacedModule {
  id: string;
  code: string;
  wall: WallId;
  layer: Layer;
  x: Mm;
  width: Mm;
  /** Override; null = the type's or the layer's standard height. */
  height: Mm | null;
  /** Corner modules: which hand. */
  handing?: "left" | "right";
  /** Corner modules: the mechanism inside, from the hardware catalog. */
  mechanism?: string | null;
  /** Tall units: facade chosen separately (§8). */
  facade?: string | null;
}

export interface PlacedAppliance {
  id: string;
  category: ApplianceCategory;
  /** Exact model; null = placement is preliminary until sizes are checked. */
  model: string | null;
  /** The module it sits in or on, chosen by the client. Null = not placed. */
  moduleId: string | null;
}

export type FacadeChoice = { mode: "auto" } | { mode: "manual"; material: string };

export interface MaterialChoice {
  carcass: string | null;
  baseFacade: string | null;
  /** Default: same decor as the carcass. */
  wallFacade: FacadeChoice;
  mezzanineFacade: FacadeChoice;
  countertop: string | null;
  countertopThickness: Mm;
}

export interface KitchenConfig {
  version: 1;
  shape: KitchenShape;
  walls: Wall[];
  ceilingHeight: Mm;
  /** Top of the furniture. Usually the ceiling or just below it. */
  kitchenHeight: Mm;
  /** Height of the mezzanine row; null = no mezzanines. */
  mezzanineHeight: Mm | null;
  legHeight: Mm;
  openings: Opening[];
  utilities: Utility[];
  boilers: BoilerZone[];
  modules: PlacedModule[];
  appliances: PlacedAppliance[];
  materials: MaterialChoice;
  handle: string | null;
  hardwareBrand: string | null;
  wallLayout: "match_base" | "individual";
  mode: "quick" | "exact";
  /** Quick mode only: running length per wall; missing = the whole free wall. */
  quickRuns: Partial<Record<WallId, Mm>>;
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

export type Severity =
  /** Blocks confirming the project. */
  | "error"
  /** Worth fixing, does not block. */
  | "warning"
  /** Only a Molly Home specialist can clear it (gas, boiler, unknown models). */
  | "specialist";

export interface Issue {
  code: string;
  severity: Severity;
  message: string;
  wall?: WallId;
  /** Modules, openings or zones involved, for highlighting on the drawing. */
  refs?: string[];
  /** How many mm are missing, when the problem is a lack of space. */
  shortage?: Mm;
}

export interface EstimateLine {
  code: string;
  label: string;
  quantity: number;
  unit: "metre" | "piece" | "set" | "sqm";
  unitPrice: Sum | null;
  total: Sum | null;
  /** False when the rule behind it has not been approved yet. */
  approved: boolean;
  /** Shown instead of a price when one cannot be given yet. */
  note?: string;
}

export interface SelfPurchase {
  label: string;
  detail: string;
}

export interface Estimate {
  mode: "quick" | "exact";
  priceVersionId: string;
  priceVersionLabel: string;
  furniture: EstimateLine[];
  countertop: EstimateLine | null;
  apron: EstimateLine | null;
  /** Sum of every line that has a price. */
  total: Sum;
  /** False when at least one line has no price yet. */
  complete: boolean;
  /** True when any line rests on an unapproved rule. */
  preliminary: boolean;
  selfPurchases: SelfPurchase[];
}
