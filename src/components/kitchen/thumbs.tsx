// Technical schemes for choice cards. They are drawn from the module's own
// type, never decorative or random (§2): until Molly Home uploads an approved
// render for a card, the card shows this scheme.

import type { KitchenShape, ModuleType } from "@/lib/kitchen/types";

const S = "#182B4C";

export function ModuleThumb({ type, className = "h-20 w-20" }: { type: ModuleType; className?: string }) {
  if (type.imageUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={type.imageUrl} alt={type.name} className={`${className} rounded-lg object-cover`} />;
  }
  const c = type.code;
  const tall = type.group === "tall";
  const wall = type.group === "wall" || type.group === "mezzanine";
  const w = c.includes("bottle") ? 24 : 56;
  const h = tall ? 90 : wall ? (type.group === "mezzanine" ? 26 : 50) : 56;
  const x = 50 - w / 2;
  const y = tall ? 5 : wall ? 10 : 34;
  const inner: React.ReactNode[] = [];
  const line = (x1: number, y1: number, x2: number, y2: number, k: string) => <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} stroke={S} strokeWidth={1.5} />;
  const knob = (cx: number, cy: number, k: string) => <rect key={k} x={cx - 5} y={cy - 1} width={10} height={2} fill={S} />;

  const drawers = /drawers-(\d)/.exec(c)?.[1];
  if (drawers) {
    const n = Number(drawers);
    for (let i = 1; i < n; i++) inner.push(line(x, y + (h * i) / n, x + w, y + (h * i) / n, `d${i}`));
    for (let i = 0; i < n; i++) inner.push(knob(50, y + (h * (i + 0.5)) / n, `k${i}`));
  } else if (c.includes("door-2") || c.includes("sink") || c.includes("tall-doors") || c.includes("pantry")) {
    inner.push(line(50, y, 50, y + h, "mid"), knob(45, y + h / 2, "k1"), knob(55, y + h / 2, "k2"));
  } else if (c.includes("door-drawer")) {
    inner.push(line(x, y + 14, x + w, y + 14, "d"), knob(50, y + 7, "k1"), knob(50, y + 30, "k2"));
  } else if (c.includes("door-1") || c.includes("lift") || c.includes("over-fridge") || c.includes("mezz") || c.includes("custom") || c.includes("technical")) {
    inner.push(knob(50, y + h - 8, "k"));
    if (c.includes("lift")) inner.push(<path key="a" d={`M50 ${y + 30} l0 -14 m-5 5 l5 -5 l5 5`} stroke={S} strokeWidth={1.5} fill="none" />);
  } else if (c.includes("shelves") || c.includes("open")) {
    for (let i = 1; i < 3; i++) inner.push(line(x, y + (h * i) / 3, x + w, y + (h * i) / 3, `s${i}`));
  } else if (c.includes("dishwasher")) {
    inner.push(<text key="t" x={50} y={y + h / 2 + 4} fontSize={11} textAnchor="middle" fill={S}>ПММ</text>);
  } else if (c.includes("hob")) {
    inner.push(line(x, y + 20, x + w, y + 20, "d"), knob(50, y + 10, "k1"), knob(50, y + 38, "k2"));
  } else if (c.includes("bottle") || c.includes("basket")) {
    for (let i = 1; i < 4; i++) inner.push(line(x + 3, y + (h * i) / 4, x + w - 3, y + (h * i) / 4, `b${i}`));
  } else if (c.includes("hood")) {
    inner.push(<path key="h" d={`M${x} ${y + h} L${x + 10} ${y + h + 18} L${x + w - 10} ${y + h + 18} L${x + w} ${y + h}`} fill="#1E1E1E" />);
  } else if (c.includes("drainer")) {
    for (let i = 1; i < 6; i++) inner.push(line(x + (w * i) / 6, y + 10, x + (w * i) / 6, y + h - 10, `g${i}`));
  }
  if (tall && (c.includes("oven") || c.includes("microwave"))) {
    if (c.includes("oven")) inner.push(<rect key="ov" x={x + 4} y={y + 40} width={w - 8} height={20} fill="#1E1E1E" />);
    if (c.includes("microwave")) inner.push(<rect key="mw" x={x + 4} y={y + (c.includes("oven") ? 22 : 35)} width={w - 8} height={14} fill="#1E1E1E" />);
  }
  if (tall && c.includes("fridge")) inner.push(line(x, y + 55, x + w, y + 55, "f"), knob(x + w - 8, y + 30, "k1"), knob(x + w - 8, y + 70, "k2"));
  if (c.includes("sink")) inner.push(<rect key="sink" x={x + 10} y={y - 4} width={w - 20} height={4} fill="#1E1E1E" />);
  if (c.includes("hob")) inner.push(<rect key="hob" x={x + 6} y={y - 3} width={w - 12} height={3} fill="#1E1E1E" />);

  if (type.group === "corner") {
    return (
      <svg viewBox="0 0 100 100" className={className} aria-hidden>
        <rect width="100" height="100" rx="10" fill="#F4F2EE" />
        <path d="M15 15 H85 V45 H45 V85 H15 Z" fill="#fff" stroke={S} strokeWidth={2} />
        {c.includes("magic") && <path d="M25 25 h12 v12 h-12z M48 25 h12 v12 h-12z" fill={S} opacity={0.6} />}
        {c.includes("carousel") && <circle cx="32" cy="32" r="12" fill="none" stroke={S} strokeWidth={2} />}
        {c.includes("diagonal") && <line x1="45" y1="45" x2="85" y2="45" stroke={S} strokeWidth={2} />}
        {c.includes("shelves") && <line x1="15" y1="30" x2="85" y2="30" stroke={S} strokeWidth={1.5} />}
        {c.includes("wall") && <text x="62" y="78" fontSize="11" fill={S}>верх</text>}
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <rect width="100" height="100" rx="10" fill="#F4F2EE" />
      {!wall && <line x1="10" y1="94" x2="90" y2="94" stroke="#9AA3B2" strokeWidth={2} />}
      {!wall && !tall && <rect x={x - 3} y={y - 3} width={w + 6} height={3} fill="#D9D2C5" />}
      <rect x={x} y={y} width={w} height={h} fill="#fff" stroke={S} strokeWidth={2} />
      {inner}
    </svg>
  );
}

export function ShapeThumb({ shape, className = "h-24 w-24" }: { shape: KitchenShape; className?: string }) {
  const run = "#A47E5B";
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <rect width="100" height="100" rx="10" fill="#F4F2EE" />
      <rect x="12" y="12" width="76" height="76" fill="#fff" stroke="#9AA3B2" strokeWidth={2} />
      <rect x="12" y="12" width="76" height="16" fill={run} />
      {shape !== "straight" && <rect x="72" y="12" width="16" height="76" fill={run} />}
      {shape === "u_shaped" && <rect x="12" y="72" width="76" height="16" fill={run} />}
    </svg>
  );
}

export function Swatch({ hex, imageUrl, className = "h-14 w-14" }: { hex: string; imageUrl?: string | null; className?: string }) {
  if (imageUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={imageUrl} alt="" className={`${className} rounded-lg object-cover`} />;
  }
  return <span className={`${className} block rounded-lg border border-black/10`} style={{ background: hex }} />;
}

/** Small schemes for room questions (window, door, boiler…). */
export function RoomIcon({ kind, className = "h-12 w-12" }: { kind: "window" | "door" | "boiler" | "water" | "socket" | "gas" | "vent" | "ceiling"; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <rect width="48" height="48" rx="8" fill="#F4F2EE" />
      {kind === "window" && <><rect x="12" y="8" width="24" height="22" fill="#DCEBF7" stroke={S} strokeWidth={1.5} /><line x1="24" y1="8" x2="24" y2="30" stroke={S} /><line x1="8" y1="32" x2="40" y2="32" stroke={S} strokeWidth={2} /></>}
      {kind === "door" && <><rect x="15" y="8" width="18" height="34" fill="#EFE9E1" stroke={S} strokeWidth={1.5} /><circle cx="29" cy="26" r="1.5" fill={S} /></>}
      {kind === "boiler" && <><rect x="14" y="8" width="20" height="24" rx="3" fill="#E9D8C8" stroke={S} strokeWidth={1.5} /><path d="M20 32 v8 M28 32 v8" stroke={S} strokeWidth={1.5} /></>}
      {kind === "water" && <path d="M24 10 C18 20 15 25 15 30 a9 9 0 0 0 18 0 c0 -5 -3 -10 -9 -20z" fill="#2E6DA4" />}
      {kind === "socket" && <><rect x="14" y="14" width="20" height="20" rx="4" fill="#fff" stroke={S} strokeWidth={1.5} /><circle cx="20" cy="24" r="1.8" fill={S} /><circle cx="28" cy="24" r="1.8" fill={S} /></>}
      {kind === "gas" && <path d="M24 9 c4 7 9 10 9 18 a9 9 0 0 1 -18 0 c0 -5 4 -7 5 -12 c2 3 3 5 4 6 c1 -4 0 -8 0 -12z" fill="#C77700" />}
      {kind === "vent" && <><circle cx="24" cy="24" r="12" fill="#fff" stroke={S} strokeWidth={1.5} /><path d="M18 20 h12 M18 24 h12 M18 28 h12" stroke={S} /></>}
      {kind === "ceiling" && <><line x1="8" y1="10" x2="40" y2="10" stroke={S} strokeWidth={2} /><line x1="8" y1="40" x2="40" y2="40" stroke={S} strokeWidth={2} /><path d="M24 12 v26 M20 16 l4 -4 l4 4 M20 34 l4 4 l4 -4" stroke={S} strokeWidth={1.5} fill="none" /></>}
    </svg>
  );
}
