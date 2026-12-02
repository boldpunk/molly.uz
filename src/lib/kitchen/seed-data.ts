// Starting contents for the constructor's database tables, taken from the
// spec (ТЗ v1.0, 01.12.2026). This is data, not logic: it is written once into
// the kc_* tables by `npm run db:seed-kitchen` and then edited in the admin
// panel. Anything the spec does not settle is marked `approved: false` or left
// null (§16) so the admin panel and the estimate show it as unconfirmed.

import type {
  HandleType,
  HardwareBrand,
  HardwareItem,
  KitchenConfig,
  Material,
  ModuleType,
  Pending,
  PriceRules,
  ProductionSettings,
  WidthRule,
} from "./types";

const yes = <T>(value: T): Pending<T> => ({ value, approved: true });
const draft = <T>(value: T | null): Pending<T> => ({ value, approved: false });

// --- Materials (§8). No other colours without Molly Home's approval. ------
export const SEED_MATERIALS: Material[] = [
  { code: "ud-white", kind: "carcass", name: "Ultradecor Белый", hex: "#F3F1EC", imageUrl: null, active: true },
  { code: "ud-cashmere", kind: "carcass", name: "Ultradecor Кашемир", hex: "#D9CFC1", imageUrl: null, active: true },
  { code: "ud-graphite", kind: "carcass", name: "Ultradecor Серый графит", hex: "#4A4C4F", imageUrl: null, active: true },
  { code: "f-graphite-matt", kind: "facade", name: "Серый графит, матовый", hex: "#4A4C4F", imageUrl: null, active: true },
  { code: "f-mint-matt", kind: "facade", name: "Мята, матовый", hex: "#B7CDBF", imageUrl: null, active: true },
  { code: "f-lightgrey-matt", kind: "facade", name: "Светло-серый, матовый", hex: "#C9CACB", imageUrl: null, active: true },
  { code: "f-walnut-latte", kind: "facade", name: "Орех Латте", hex: "#A47E5B", imageUrl: null, active: true },
  { code: "f-oak-light", kind: "facade", name: "Дуб светлый", hex: "#D6BC94", imageUrl: null, active: true },
  { code: "ct-light-stone", kind: "countertop", name: "Светлый камень", hex: "#E6E1D8", imageUrl: null, active: true },
];

export const SEED_HARDWARE_BRANDS: HardwareBrand[] = [
  { code: "higold", name: "HIGOLD", active: true },
  { code: "blum", name: "BLUM", active: true },
];

export const SEED_HARDWARE_ITEMS: HardwareItem[] = [
  { code: "magic-corner", brand: "", name: "Magic Corner", customerSupplied: false, active: true },
  { code: "carousel", brand: "", name: "Карусель", customerSupplied: false, active: true },
];

// Gola is the test project's choice, not a standard for every project (§4 step 9).
export const SEED_HANDLES: HandleType[] = [
  { code: "gola-black-matt", name: "Gola-профиль, чёрный матовый", active: true },
];

// --- Modules (§4 steps 4–7). Widths for ordinary modules are a draft range
// until the first-release catalog is confirmed (§16 q.12). ----------------
const ordinary: WidthRule = { mode: "range", min: 150, max: 1200, step: 50 };
const fixedList = (widths: number[]): WidthRule => ({ mode: "list", widths });
const makerCatalog = (widths: number[] = []): WidthRule => ({ mode: "catalog", widths });

type Seed = Omit<ModuleType, "imageUrl" | "active" | "approved" | "height"> & { height?: number | null; approved?: boolean };
const mod = (m: Seed): ModuleType => ({ imageUrl: null, active: true, approved: false, height: null, ...m });

export const SEED_MODULES: ModuleType[] = [
  // Base
  ...[1, 2, 3, 4].map((n) =>
    mod({ code: `base-drawers-${n}`, group: "base", name: `Шкаф с ${n} ${n === 1 ? "ящиком" : "ящиками"}`, description: "Нижний модуль с выдвижными ящиками.", width: ordinary, defaultWidth: 600, depth: 560, role: "plain" })
  ),
  mod({ code: "base-door-1", group: "base", name: "Шкаф с одной дверью", description: "Нижний модуль с распашной дверью и полкой.", width: ordinary, defaultWidth: 450, depth: 560, role: "plain" }),
  mod({ code: "base-door-2", group: "base", name: "Шкаф с двумя дверями", description: "Нижний модуль с двумя дверями и полкой.", width: ordinary, defaultWidth: 600, depth: 560, role: "plain" }),
  mod({ code: "base-door-drawer", group: "base", name: "Дверь + ящик", description: "Ящик сверху, дверь снизу.", width: ordinary, defaultWidth: 600, depth: 560, role: "plain" }),
  mod({ code: "base-shelves", group: "base", name: "Шкаф с полками", description: "Открытый нижний модуль с полками.", width: ordinary, defaultWidth: 450, depth: 560, role: "plain" }),
  mod({ code: "base-sink", group: "base", name: "Модуль под мойку", description: "Только 600, 700, 800 или 900 мм. Мойка по центру.", width: fixedList([600, 700, 800, 900]), defaultWidth: 800, depth: 560, role: "sink", approved: true }),
  mod({ code: "base-hob", group: "base", name: "Модуль под варочную поверхность", description: "Ящики под варочной панелью.", width: ordinary, defaultWidth: 600, depth: 560, role: "hob" }),
  mod({ code: "base-bottle", group: "base", name: "Бутылочница", description: "Узкий выдвижной модуль. Размер по каталогу производителя.", width: makerCatalog([200]), defaultWidth: 200, depth: 560, role: "plain" }),
  mod({ code: "base-basket", group: "base", name: "Выдвижная корзина", description: "Размер по каталогу производителя механизма.", width: makerCatalog(), defaultWidth: null, depth: 560, role: "plain" }),
  mod({ code: "base-dishwasher", group: "base", name: "Модуль под ПММ", description: "Ниша под встраиваемую посудомоечную машину.", width: fixedList([450, 600]), defaultWidth: 600, depth: 560, role: "dishwasher" }),
  mod({ code: "base-custom", group: "base", name: "Индивидуальный модуль", description: "Размер и наполнение по согласованию с дизайнером.", width: ordinary, defaultWidth: 600, depth: 560, role: "custom" }),
  // Wall (main row 800 mm)
  mod({ code: "wall-door-1", group: "wall", name: "Верхний шкаф, одна дверь", description: "Высота 800 мм.", width: ordinary, defaultWidth: 450, depth: 300, role: "plain" }),
  mod({ code: "wall-door-2", group: "wall", name: "Верхний шкаф, две двери", description: "Высота 800 мм.", width: ordinary, defaultWidth: 600, depth: 300, role: "plain" }),
  mod({ code: "wall-shelves", group: "wall", name: "Верхний шкаф с полками", description: "Высота 800 мм.", width: ordinary, defaultWidth: 600, depth: 300, role: "plain" }),
  mod({ code: "wall-hood", group: "wall", name: "Шкаф под вытяжку", description: "Над варочной панелью, с проходом под воздуховод.", width: ordinary, defaultWidth: 600, depth: 300, role: "hood" }),
  mod({ code: "wall-drainer", group: "wall", name: "Шкаф под посудосушитель", description: "Только 600, 700, 800 или 900 мм.", width: fixedList([600, 700, 800, 900]), defaultWidth: 800, depth: 300, role: "dish_drainer", approved: true }),
  mod({ code: "wall-lift", group: "wall", name: "Шкаф с подъёмным механизмом", description: "Фасад открывается вверх.", width: ordinary, defaultWidth: 600, depth: 300, role: "plain" }),
  mod({ code: "wall-open", group: "wall", name: "Открытая ниша", description: "Без фасада.", width: ordinary, defaultWidth: 300, depth: 300, role: "plain" }),
  mod({ code: "wall-over-fridge", group: "wall", name: "Шкаф над холодильником", description: "Над отдельностоящим холодильником.", width: ordinary, defaultWidth: 600, depth: 300, role: "plain" }),
  // Tall units: carcass always the kitchen's carcass, facade chosen separately.
  mod({ code: "tall-doors", group: "tall", name: "Пенал с дверями", description: "Корпус как у кухни, фасад выбирается отдельно.", width: ordinary, defaultWidth: 600, depth: 560, role: "plain" }),
  mod({ code: "tall-shelves", group: "tall", name: "Пенал с полками", description: "Корпус как у кухни, фасад выбирается отдельно.", width: ordinary, defaultWidth: 600, depth: 560, role: "plain" }),
  mod({ code: "tall-oven", group: "tall", name: "Пенал под духовку", description: "Духовой шкаф на уровне пояса.", width: fixedList([600]), defaultWidth: 600, depth: 560, role: "oven" }),
  mod({ code: "tall-microwave", group: "tall", name: "Пенал под микроволновку", description: "Ниша под встраиваемую микроволновую печь.", width: fixedList([600]), defaultWidth: 600, depth: 560, role: "microwave" }),
  mod({ code: "tall-oven-microwave", group: "tall", name: "Пенал под духовку и микроволновку", description: "Духовка на уровне пояса, микроволновка над ней.", width: fixedList([600]), defaultWidth: 600, depth: 560, role: "oven_microwave" }),
  mod({ code: "tall-fridge", group: "tall", name: "Пенал под холодильник", description: "Под встраиваемый холодильник, размер по модели.", width: fixedList([600]), defaultWidth: 600, depth: 560, role: "fridge" }),
  mod({ code: "tall-baskets", group: "tall", name: "Пенал с выдвижными корзинами", description: "Размеры механизма по каталогу производителя.", width: makerCatalog(), defaultWidth: null, depth: 560, role: "plain" }),
  mod({ code: "tall-pantry", group: "tall", name: "Пенал для хранения продуктов", description: "Полки и внутренние ящики.", width: ordinary, defaultWidth: 600, depth: 560, role: "plain" }),
  mod({ code: "tall-technical", group: "tall", name: "Пенал для технического оборудования", description: "Закрывает оборудование; проверяет специалист.", width: ordinary, defaultWidth: 600, depth: 560, role: "technical" }),
  mod({ code: "tall-custom", group: "tall", name: "Индивидуальный пенал", description: "По согласованию с дизайнером.", width: ordinary, defaultWidth: 600, depth: 560, role: "custom" }),
  // Corners
  mod({ code: "corner-blind", group: "corner", name: "Угловой глухой", description: "Простой угловой модуль без механизма.", width: ordinary, defaultWidth: 1000, depth: 560, role: "corner" }),
  mod({ code: "corner-shelves", group: "corner", name: "Угловой с полками", description: "Угловой модуль с полками.", width: ordinary, defaultWidth: 1000, depth: 560, role: "corner" }),
  mod({ code: "corner-carousel", group: "corner", name: "Угловой с каруселью", description: "Размер по каталогу производителя.", width: makerCatalog(), defaultWidth: null, depth: 560, role: "corner", compatibleHardware: ["carousel"] }),
  mod({ code: "corner-magic", group: "corner", name: "Magic Corner", description: "Выдвижной угловой механизм. Размер по каталогу производителя.", width: makerCatalog(), defaultWidth: null, depth: 560, role: "corner", compatibleHardware: ["magic-corner"] }),
  mod({ code: "corner-wall", group: "corner", name: "Верхний угловой", description: "Угловой шкаф верхнего ряда.", width: ordinary, defaultWidth: 600, depth: 300, role: "corner" }),
  mod({ code: "corner-diagonal", group: "corner", name: "Диагональный угловой", description: "Угол со скошенным фасадом.", width: ordinary, defaultWidth: 900, depth: 560, role: "corner" }),
  // Mezzanines
  mod({ code: "mezz-door", group: "mezzanine", name: "Антресоль", description: "Над верхним рядом, от 300 мм.", width: ordinary, defaultWidth: 600, depth: 300, role: "plain" }),
];

// --- Production standards (§5) ---------------------------------------------
export const SEED_SETTINGS: ProductionSettings = {
  baseCarcassWithDishwasher: yes(710),
  baseCarcassWithoutDishwasher: draft<number>(null), // §16 q.11
  standardLegs: yes(100),
  legAdjustment: yes(20),
  minLowerHeightWithDishwasher: yes(830),
  wallRowHeight: yes(800),
  mezzanineMinHeight: yes(300),
  baseDepth: draft(560),
  wallDepth: draft(300),
  cornerFiller: draft(50),
  boilerClearanceSide: draft<number>(null), // §16 q.1
  boilerClearanceTop: draft<number>(null),
};

// --- First price version (§5, §4 step 12) ------------------------------------
export const SEED_PRICE_RULES: Omit<PriceRules, "versionId"> = {
  versionLabel: "Прайс 1 (черновик из ТЗ)",
  linear: {
    baseHeight: yes(2700),
    basePricePerMetre: yes(3_600_000),
    stepHeight: yes(50),
    stepPrice: yes(120_000),
    rounding: draft("ceil"), // §16 q.9 — the spec's proposed formula
    belowBasePricePerMetre: draft<number>(null), // §16 q.8
    appliesToTall: draft<boolean>(null), // §16 q.10
    appliesToMezzanine: draft<boolean>(null),
    appliesToCorner: draft<boolean>(null),
  },
  countertop: {
    pieceLength: draft<number>(null), // "about 3–4 m" — §16 q.6
    piecePrice: draft(1_200_000),
  },
  apron: {
    unit: draft("set"), // §16 q.7
    price: draft(1_200_000),
  },
  modules: {},
  hardware: {},
  handles: {},
};

// --- The test project from §6 -----------------------------------------------
export const TEST_PROJECT: KitchenConfig = {
  version: 1,
  shape: "l_shaped",
  walls: [
    { id: "A", length: 3000 },
    { id: "B", length: 3000 },
  ],
  ceilingHeight: 2650,
  kitchenHeight: 2650,
  mezzanineHeight: 300, // "от 300 мм", exact height is §16 q.4
  legHeight: 150,
  openings: [
    { id: "win-b", kind: "window", wall: "B", x: 900, width: 1200, sillHeight: 950, height: 1400, opens: "outward" },
  ],
  utilities: [
    { id: "water-b", kind: "water", wall: "B", x: 1500, z: 500 },
    { id: "sewer-b", kind: "sewer", wall: "B", x: 1500, z: 300 },
    { id: "sockets-a", kind: "socket", wall: "A", x: 1500, z: 1100 },
  ],
  boilers: [
    {
      id: "boiler",
      kind: "water_heater",
      model: "",
      wall: "A",
      x: 0,
      width: 450,
      height: 800,
      depth: 300,
      mountHeight: 1700,
      clearanceSide: null,
      clearanceTop: null,
      keepFloorClear: true,
      notes: "Нельзя переносить на стену B.",
    },
  ],
  modules: [
    { id: "a-tall", code: "tall-oven-microwave", wall: "A", layer: "tall", x: 450, width: 600, height: null, facade: null },
    { id: "a-drawers", code: "base-drawers-3", wall: "A", layer: "base", x: 1050, width: 600, height: null },
    { id: "a-doors", code: "base-door-2", wall: "A", layer: "base", x: 1650, width: 600, height: null },
    { id: "a-hob", code: "base-hob", wall: "A", layer: "base", x: 2250, width: 600, height: null },
    { id: "a-bottle", code: "base-bottle", wall: "A", layer: "base", x: 2850, width: 200, height: null },
    { id: "b-sink", code: "base-sink", wall: "B", layer: "base", x: 1100, width: 800, height: null },
    { id: "b-dw", code: "base-dishwasher", wall: "B", layer: "base", x: 1900, width: 600, height: null },
    { id: "b-drawers", code: "base-drawers-3", wall: "B", layer: "base", x: 2500, width: 600, height: null },
  ],
  appliances: [
    { id: "hob", category: "hob", model: null, moduleId: "a-hob" },
    { id: "hood", category: "hood", model: null, moduleId: "a-hob" },
    { id: "oven", category: "oven", model: null, moduleId: "a-tall" },
    { id: "mw", category: "microwave", model: null, moduleId: "a-tall" },
    { id: "dw", category: "dishwasher", model: null, moduleId: "b-dw" },
  ],
  materials: {
    carcass: "ud-cashmere",
    baseFacade: "f-walnut-latte",
    wallFacade: { mode: "auto" },
    mezzanineFacade: { mode: "manual", material: "f-walnut-latte" },
    countertop: "ct-light-stone",
    countertopThickness: 38,
  },
  handle: "gola-black-matt",
  hardwareBrand: "higold",
  wallLayout: "match_base",
  mode: "quick",
  quickRuns: {},
};
