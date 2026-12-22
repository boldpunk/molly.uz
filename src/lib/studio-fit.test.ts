import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { fitStudioShot } from "./studio-fit";

const canvas = (background: string) => sharp({ create: { width: 600, height: 400, channels: 3, background } });
const sofa = { create: { width: 580, height: 200, channels: 3 as const, background: "#803020" } };

describe("studio shots", () => {
  it("tells a product on white from an interior", async () => {
    const studio = await canvas("#fff").composite([{ input: sofa, left: 10, top: 150 }]).png().toBuffer();
    const interior = await canvas("#7a6a58").png().toBuffer();
    expect(await fitStudioShot(studio, 300, 1)).not.toBeNull();
    expect(await fitStudioShot(interior, 300, 1)).toBeNull();
  });

  it("keeps the whole object inside a square frame with clear margins", async () => {
    const studio = await canvas("#fff").composite([{ input: sofa, left: 10, top: 150 }]).png().toBuffer();
    const out = await (await fitStudioShot(studio, 300, 1))!.png().toBuffer();
    const { info } = await sharp(out).trim({ background: "#fff" }).toBuffer({ resolveWithObject: true });
    expect((await sharp(out).metadata()).height).toBe(300);
    expect(info.width).toBeGreaterThan(245);
    expect(info.width).toBeLessThanOrEqual(260);
    expect(info.width / info.height).toBeCloseTo(2.9, 1);
  });
});
