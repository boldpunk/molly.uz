import sharp, { type Sharp } from "sharp";

// Product photos come in two kinds. An interior fills its frame and may be
// cropped; a studio shot on white is the object itself, and a crop cuts the
// arms off a sofa. The frame's shape is in the URL (#fit-1.25), and this
// decides which kind the photo is.
export const FRAME_RATIOS = new Set(["1", "1.25", "1.5"]);

const SAMPLE = 48;
const WHITE = 240;
/** Clear space around the object, as a share of the frame. */
const MARGIN = 0.07;

interface Pixels {
  data: Buffer;
  raw: { width: number; height: number; channels: 3 };
}

/**
 * True when the photo's top edge and all four corners are plain white. The
 * middle of the sides is not checked: a wide sofa may touch them.
 */
function isStudioShot({ data, raw: { width, height } }: Pixels): boolean {
  let hits = 0;
  let total = 0;
  const check = (x: number, y: number) => {
    const i = (Math.min(height - 1, Math.floor(y)) * width + Math.min(width - 1, Math.floor(x))) * 3;
    total++;
    if (data[i] >= WHITE && data[i + 1] >= WHITE && data[i + 2] >= WHITE) hits++;
  };
  const dx = width / SAMPLE;
  const dy = height / SAMPLE;
  for (let i = 0; i < SAMPLE; i++) check(i * dx, dy / 2);
  for (let i = 0; i < SAMPLE / 6; i++) {
    for (const x of [dx / 2, width - dx / 2]) {
      check(x, i * dy);
      check(x, height - 1 - i * dy);
    }
  }
  return hits / total > 0.93;
}

/**
 * The object trimmed of its white margins and centred in a frame of `ratio`,
 * or null when the photo is an interior and should be used as it is.
 */
export async function fitStudioShot(source: Buffer, width: number, ratio: number): Promise<Sharp | null> {
  // Decode once, already shrunk to about what the frame needs.
  const { data, info } = await sharp(source)
    .rotate()
    .flatten({ background: "#fff" })
    .toColourspace("srgb")
    .resize({ width: Math.min(2048, width * 2), withoutEnlargement: true, kernel: "cubic" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const pixels: Pixels = { data, raw: { width: info.width, height: info.height, channels: 3 } };
  if (info.channels !== 3 || !isStudioShot(pixels)) return null;

  const height = Math.round(width / ratio);
  const padX = Math.round(width * MARGIN);
  const padY = Math.round(height * MARGIN);
  const object = await sharp(data, { raw: pixels.raw })
    .trim({ background: "#fff", threshold: 14 })
    .resize(width - padX * 2, height - padY * 2, { fit: "contain", background: "#fff" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return sharp(object.data, {
    raw: { width: object.info.width, height: object.info.height, channels: object.info.channels as 3 },
  }).extend({ top: padY, bottom: padY, left: padX, right: padX, background: "#fff" });
}
