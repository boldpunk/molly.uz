"use client";

// Every next/image goes through /api/img (see app/api/img/route.ts), which
// serves a WebP of just the width the layout needs. Vector and inline images
// are already as small as they get and pass through untouched.
const QUALITIES = [60, 75, 85];

export default function imageLoader({
  src,
  width,
  quality,
}: {
  src: string;
  width: number;
  quality?: number;
}): string {
  // "#fit-1.25" asks for a frame of that shape: a studio shot on white comes
  // back whole and centred in it, an interior comes back untouched.
  const [, file, ratio] = /^(.*?)(?:#fit-([\d.]+))?$/.exec(src) ?? [null, src, undefined];
  src = file;
  if (src.startsWith("data:") || /\.svg(\?|$)/i.test(src)) return src;
  const q = QUALITIES.reduce((best, v) =>
    Math.abs(v - (quality ?? 75)) < Math.abs(best - (quality ?? 75)) ? v : best
  );
  return `/api/img?src=${encodeURIComponent(src)}&w=${width}&q=${q}${ratio ? `&fit=${ratio}` : ""}`;
}
