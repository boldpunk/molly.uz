// Server-side PDF of a kitchen project (§8). Everything in it comes from
// analyze() and buildScene(), the same as the page, so the PDF can never
// show a different price or layout. No cost, margin or internal notes.

import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import { analyze } from "./index";
import { formatSum } from "./labels";
import { LOGO_PATH, LOGO_VIEWBOX } from "./pdf-logo";
import { buildScene, type SceneBox } from "./scene";
import type { Catalog, KitchenConfig, PriceRules, ProductionSettings } from "./types";

const FONT_DIR = path.join(process.cwd(), "src/lib/kitchen/fonts");
const NAVY = rgb(0x18 / 255, 0x2b / 255, 0x4c / 255);
const GREY = rgb(0.45, 0.48, 0.55);
const LIGHT = rgb(0.9, 0.91, 0.93);
const RED = rgb(0.75, 0.22, 0.17);
const AMBER = rgb(0.6, 0.38, 0.05);

const A4 = { w: 595.28, h: 841.89 };
const M = 42;

const SHAPES = { straight: "Прямая", l_shaped: "Угловая (Г-образная)", u_shaped: "П-образная" } as const;
const LAYERS = { base: "Нижний", wall: "Верхний", tall: "Пенал", mezzanine: "Антресоль" } as const;
const CONTACTS = { call: "Звонок", telegram: "Telegram", whatsapp: "WhatsApp" } as const;

export interface PdfInput {
  cfg: KitchenConfig;
  catalog: Catalog;
  settings: ProductionSettings;
  rules: PriceRules;
  number: string | null;
  date: Date;
  client: { name: string; phone: string; contactMethod: keyof typeof CONTACTS } | null;
}

function hex(c: string): RGB {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return rgb(0.85, 0.85, 0.85);
  const n = parseInt(m[1], 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** A page cursor that starts a new page when the next block would not fit. */
class Writer {
  page!: PDFPage;
  y = 0;
  constructor(
    private doc: PDFDocument,
    public font: PDFFont,
    public bold: PDFFont,
  ) {
    this.newPage();
  }
  newPage() {
    this.page = this.doc.addPage([A4.w, A4.h]);
    this.y = A4.h - M;
  }
  need(h: number) {
    if (this.y - h < M + 20) this.newPage();
  }
  wrap(text: string, size: number, width: number, font = this.font): string[] {
    const out: string[] = [];
    for (const para of text.split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) > width && line) {
          out.push(line);
          line = word;
        } else line = next;
      }
      out.push(line);
    }
    return out;
  }
  text(text: string, { size = 9.5, font = this.font, color = NAVY, x = M, width = A4.w - 2 * M, gap = 3 }: { size?: number; font?: PDFFont; color?: RGB; x?: number; width?: number; gap?: number } = {}) {
    for (const line of this.wrap(text, size, width, font)) {
      this.need(size + gap);
      this.page.drawText(line, { x, y: this.y - size, size, font, color });
      this.y -= size + gap;
    }
  }
  heading(text: string) {
    this.need(40);
    this.y -= 10;
    this.page.drawText(text, { x: M, y: this.y - 12, size: 12, font: this.bold, color: NAVY });
    this.y -= 18;
    this.page.drawLine({ start: { x: M, y: this.y }, end: { x: A4.w - M, y: this.y }, thickness: 0.5, color: LIGHT });
    this.y -= 6;
  }
  /** Two-column rows: a label and a value (the value right-aligned when `right`). */
  row(label: string, value: string, { right = false, boldValue = false, color = NAVY }: { right?: boolean; boldValue?: boolean; color?: RGB } = {}) {
    const size = 9.5;
    const valueFont = boldValue ? this.bold : this.font;
    const labelW = right ? A4.w - 2 * M - 130 : 170;
    const labelLines = this.wrap(label, size, labelW - 8);
    const valueLines = right ? [value] : this.wrap(value, size, A4.w - 2 * M - labelW);
    const h = Math.max(labelLines.length, valueLines.length) * (size + 3) + 2;
    this.need(h);
    labelLines.forEach((l, i) => this.page.drawText(l, { x: M, y: this.y - size - i * (size + 3), size, font: this.font, color: right ? NAVY : GREY }));
    valueLines.forEach((l, i) => {
      const x = right ? A4.w - M - valueFont.widthOfTextAtSize(l, size) : M + labelW;
      this.page.drawText(l, { x, y: this.y - size - i * (size + 3), size, font: valueFont, color });
    });
    this.y -= h;
  }
}

const KIND_ORDER: Record<SceneBox["kind"], number> = { window: 0, door: 0, apron: 1, boiler: 2, module: 3, countertop: 4, sink: 5, appliance: 6, utility: 7 };

function drawScheme(w: Writer, cfg: KitchenConfig, scene: SceneBox[], heights: { worktop: number; wallBottom: number }) {
  const GAP = 400;
  // Each wall's drawn extent includes anything sticking out past its ends, so the scheme always fits the page.
  const extent = new Map(
    cfg.walls.map((wall) => {
      const on = scene.filter((b) => b.wall === wall.id && b.width > 0);
      return [wall.id, { from: Math.min(0, ...on.map((b) => b.x)), to: Math.max(wall.length, ...on.map((b) => b.x + b.width)) }];
    }),
  );
  const span = (id: string) => extent.get(id as KitchenConfig["walls"][number]["id"])!;
  const total = cfg.walls.reduce((s, x) => s + span(x.id).to - span(x.id).from, 0) + GAP * (cfg.walls.length - 1);
  const width = A4.w - 2 * M;
  const s = Math.min(width / total, 190 / cfg.ceilingHeight);
  const h = cfg.ceilingHeight * s;
  w.need(h + 40);
  const floor = w.y - h - 4;
  const page = w.page;
  let x0 = M + (width - total * s) / 2;
  for (const wall of cfg.walls) {
    const { from, to } = span(wall.id);
    const X = (mm: number) => x0 + (mm - from) * s;
    const Y = (mm: number) => floor + mm * s;
    page.drawRectangle({ x: X(0), y: Y(0), width: wall.length * s, height: h, color: rgb(0.98, 0.98, 0.97), borderColor: LIGHT, borderWidth: 0.5 });
    for (const b of scene.filter((x) => x.wall === wall.id).sort((a, c) => KIND_ORDER[a.kind] - KIND_ORDER[c.kind])) {
      if (b.kind === "utility") {
        page.drawCircle({ x: X(b.x), y: Y(b.z), size: 2, color: hex(b.color) });
        continue;
      }
      if (b.width <= 0 || b.height <= 0) continue;
      page.drawRectangle({
        x: X(b.x),
        y: Y(b.z),
        width: b.width * s,
        height: Math.max(b.height * s, 0.6),
        color: hex(b.color),
        borderColor: b.conflict ? RED : b.kind === "module" ? hex(b.edge ?? "#999999") : GREY,
        borderWidth: b.conflict ? 1.4 : 0.5,
        borderDashArray: b.tentative ? [2, 2] : undefined,
        opacity: b.kind === "apron" ? 0.5 : 1,
      });
    }
    page.drawLine({ start: { x: X(0), y: Y(0) }, end: { x: X(wall.length), y: Y(0) }, thickness: 1, color: NAVY });
    const label = `Стена ${wall.id} · ${wall.length} мм`;
    page.drawText(label, { x: X(wall.length / 2) - w.font.widthOfTextAtSize(label, 8) / 2, y: floor - 12, size: 8, font: w.font, color: NAVY });
    x0 += (to - from + GAP) * s;
  }
  w.y = floor - 18;
  w.text(`Столешница на высоте ${heights.worktop} мм от пола, низ верхних шкафов — ${heights.wallBottom} мм. Красная рамка — конфликт, пунктир — размер уточняется.`, { size: 8, color: GREY });
}

export async function renderKitchenPdf(input: PdfInput): Promise<Uint8Array> {
  const { cfg, catalog, settings, rules } = input;
  const a = analyze(cfg, catalog, settings, rules);
  const scene = buildScene(cfg, catalog, a.heights, a.materials, a.issues, settings.baseDepth.value ?? 600, settings.wallDepth.value ?? 320);

  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const [regular, boldBytes] = await Promise.all([readFile(path.join(FONT_DIR, "Montserrat-Regular.ttf")), readFile(path.join(FONT_DIR, "Montserrat-Bold.ttf"))]);
  const font = await doc.embedFont(regular, { subset: true });
  const bold = await doc.embedFont(boldBytes, { subset: true });
  doc.setTitle(input.number ? `Проект кухни ${input.number}` : "Проект кухни");
  doc.setAuthor("Molly Home");
  doc.setCreator("molly.uz");

  const w = new Writer(doc, font, bold);

  // Header: logo, number and date.
  const logoW = 130;
  const ls = logoW / LOGO_VIEWBOX.width;
  w.page.drawSvgPath(LOGO_PATH, { x: M, y: A4.h - M + 8, scale: ls, color: NAVY });
  const title = input.number ? `Проект кухни ${input.number}` : "Проект кухни (черновик)";
  w.page.drawText(title, { x: A4.w - M - bold.widthOfTextAtSize(title, 13), y: A4.h - M - 14, size: 13, font: bold, color: NAVY });
  const date = input.date.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Tashkent" });
  w.page.drawText(date, { x: A4.w - M - font.widthOfTextAtSize(date, 9), y: A4.h - M - 30, size: 9, font, color: GREY });
  w.y = A4.h - M - LOGO_VIEWBOX.height * ls - 6;

  if (input.client) {
    w.heading("Клиент");
    w.row("Имя", input.client.name);
    w.row("Телефон", input.client.phone);
    w.row("Способ связи", CONTACTS[input.client.contactMethod]);
  }

  w.heading("Помещение");
  w.row("Форма кухни", SHAPES[cfg.shape]);
  w.row("Стены", cfg.walls.map((x) => `${x.id}: ${x.length} мм`).join(", "));
  w.row("Высота потолка", `${cfg.ceilingHeight} мм`);
  w.row("Высота кухни", `${cfg.kitchenHeight} мм${cfg.mezzanineHeight ? `, антресоли ${cfg.mezzanineHeight} мм` : ""}`);
  w.row("Ножки / столешница", `${cfg.legHeight} мм / ${a.heights.worktop} мм от пола`);
  for (const o of cfg.openings) w.row(o.kind === "window" ? "Окно" : "Дверь", `стена ${o.wall}, от ${o.x} мм, ширина ${o.width} мм${o.kind === "window" ? `, подоконник ${o.sillHeight} мм` : ""}`);
  for (const b of cfg.boilers) w.row("Бойлер / оборудование", `стена ${b.wall}, от ${b.x} мм, ${b.width}×${b.height} мм, на высоте ${b.mountHeight} мм${b.model ? `, ${b.model}` : ""}`);

  w.heading("Схема");
  drawScheme(w, cfg, scene, a.heights);

  w.heading("Модули");
  const modules = [...cfg.modules].sort((x, y) => x.wall.localeCompare(y.wall) || x.layer.localeCompare(y.layer) || x.x - y.x);
  if (modules.length === 0) w.text("Модули не добавлены.", { color: GREY });
  for (const m of modules) {
    const box = scene.find((b) => b.id === m.id);
    const t = catalog.modules.find((x) => x.code === m.code);
    const mech = m.mechanism ? catalog.hardwareItems.find((x) => x.code === m.mechanism)?.name : null;
    w.row(`Стена ${m.wall} · ${LAYERS[m.layer]} · от ${m.x} мм`, `${t?.name ?? m.code}, ${m.width}×${box?.height ?? m.height ?? "—"} мм${mech ? `, ${mech}` : ""}${m.handing ? `, ${m.handing === "left" ? "левое" : "правое"} исполнение` : ""}`);
  }

  w.heading("Материалы и фурнитура");
  const name = (f: { material: { name: string } | null; source: string }) => (f.material ? `${f.material.name}${f.source === "auto" ? " (как корпус)" : ""}` : "не выбрано");
  w.row("Корпус", name(a.materials.carcass));
  w.row("Фасады нижних", name(a.materials.baseFacade));
  w.row("Фасады верхних", name(a.materials.wallFacade));
  if (cfg.modules.some((m) => m.layer === "mezzanine")) w.row("Фасады антресолей", name(a.materials.mezzanineFacade));
  for (const [id, f] of Object.entries(a.materials.tallFacades)) {
    const m = cfg.modules.find((x) => x.id === id);
    if (m) w.row(`Фасад пенала (стена ${m.wall}, от ${m.x} мм)`, name(f));
  }
  w.row("Столешница", `${name(a.materials.countertop)}, толщина ${cfg.materials.countertopThickness} мм`);
  w.row("Фартук", `${name(a.materials.apron)} (в цвет столешницы)`);
  w.row("Ручки", cfg.handle ? (catalog.handles.find((x) => x.code === cfg.handle)?.name ?? cfg.handle) : "не выбраны");
  w.row("Фурнитура", cfg.hardwareBrand ? (catalog.hardwareBrands.find((x) => x.code === cfg.hardwareBrand)?.name ?? cfg.hardwareBrand) : "не выбрана");

  const e = a.estimate;
  w.heading(`Предварительная стоимость (${e.mode === "quick" ? "быстрый расчёт" : "точный расчёт"})`);
  for (const l of [...e.furniture, e.countertop, e.apron]) {
    if (!l) continue;
    w.row(l.label + (l.total != null && !l.approved ? " (предварительно)" : ""), l.total != null ? formatSum(l.total) : "уточнит менеджер", { right: true, color: l.total == null ? AMBER : NAVY });
    if (l.total == null && l.note) w.text(l.note, { size: 8, color: AMBER, x: M + 10, width: A4.w - 2 * M - 150 });
  }
  w.y -= 4;
  w.row("Итого предварительно", formatSum(e.total), { right: true, boldValue: true });
  if (!e.complete) w.text("Часть позиций без цены: их стоимость уточнит менеджер.", { size: 8.5, color: AMBER });
  w.text(`Прайс: ${e.priceVersionLabel}.`, { size: 8, color: GREY });

  if (e.selfPurchases.length) {
    w.heading("Приобретается заказчиком самостоятельно");
    for (const s of e.selfPurchases) w.row(s.label, s.detail);
  }

  const shown = a.issues;
  if (shown.length) {
    w.heading("Замечания проверки");
    const tag = { error: "Конфликт", warning: "Внимание", specialist: "Проверит специалист" } as const;
    // The same message for several elements is listed once, with a count.
    const lines = new Map<string, { text: string; error: boolean; n: number }>();
    for (const i of shown) {
      const text = `${tag[i.severity]}${i.wall ? ` · стена ${i.wall}` : ""}: ${i.message}`;
      const prev = lines.get(text);
      if (prev) prev.n++;
      else lines.set(text, { text, error: i.severity === "error", n: 1 });
    }
    for (const l of lines.values()) w.text(l.n > 1 ? `${l.text} (×${l.n})` : l.text, { size: 8.5, color: l.error ? RED : NAVY });
  }

  w.y -= 8;
  w.need(40);
  w.text("Расчёт предварительный и требует проверки специалистом Molly Home. Окончательная стоимость определяется после замера и согласования проекта.", { size: 9, font: bold });

  // Footer on every page.
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const t = `molly.uz · ${i + 1} / ${pages.length}`;
    p.drawText(t, { x: A4.w - M - font.widthOfTextAtSize(t, 7.5), y: M / 2, size: 7.5, font, color: GREY });
  });
  return doc.save();
}
