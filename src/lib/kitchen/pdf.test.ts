import { describe, expect, it } from "vitest";
import { renderKitchenPdf } from "./pdf";
import { SEED_HANDLES, SEED_HARDWARE_BRANDS, SEED_HARDWARE_ITEMS, SEED_MATERIALS, SEED_MODULES, SEED_PRICE_RULES, SEED_SETTINGS, TEST_PROJECT } from "./seed-data";

describe("kitchen PDF (§8)", () => {
  it("renders the test project with Cyrillic text", async () => {
    const bytes = await renderKitchenPdf({
      cfg: { ...structuredClone(TEST_PROJECT), materials: { ...TEST_PROJECT.materials, carcass: SEED_MATERIALS.find((m) => m.kind === "carcass")!.code } },
      catalog: { modules: SEED_MODULES, materials: SEED_MATERIALS, hardwareBrands: SEED_HARDWARE_BRANDS, hardwareItems: SEED_HARDWARE_ITEMS, appliances: [], handles: SEED_HANDLES },
      settings: SEED_SETTINGS,
      rules: { versionId: "v1", ...SEED_PRICE_RULES },
      number: "KC-2026-0001",
      date: new Date("2026-12-02T10:00:00Z"),
      client: { name: "Тест", phone: "+998 90 000 00 00", contactMethod: "telegram" },
    });
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(10_000);
    if (process.env.KC_PDF_OUT) (await import("node:fs")).writeFileSync(process.env.KC_PDF_OUT, bytes);
  });
});
