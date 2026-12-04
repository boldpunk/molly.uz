"use client";

import type { Heights } from "@/lib/kitchen/heights";
import type { SceneBox } from "@/lib/kitchen/scene";
import type { Issue, KitchenConfig, Mm, WallId } from "@/lib/kitchen/types";

const RED = "#C0392B";
const NAVY = "#182B4C";

/**
 * Unfolded elevation of every wall, side by side, at true scale. Only reads
 * the scene: nothing here decides sizes or rules.
 */
export function Elevation({
  cfg,
  scene,
  heights,
  issues,
  selected,
  onSelect,
  focusWall,
}: {
  cfg: KitchenConfig;
  scene: SceneBox[];
  heights: Heights;
  issues: Issue[];
  selected?: string | null;
  onSelect?: (id: string) => void;
  focusWall?: WallId | null;
}) {
  const walls = focusWall ? cfg.walls.filter((w) => w.id === focusWall) : cfg.walls;
  const GAP = 500;
  const PAD = 350;
  const H = cfg.ceilingHeight;
  const offsets = new Map<WallId, Mm>();
  let acc = PAD;
  for (const w of walls) {
    offsets.set(w.id, acc);
    acc += w.length + GAP;
  }
  // Leave room for anything that sticks out past the last wall's end.
  const overflow = Math.max(0, ...scene.filter((b) => walls.some((w) => w.id === b.wall)).map((b) => b.x + b.width - (cfg.walls.find((w) => w.id === b.wall)?.length ?? 0)));
  const W = acc - GAP + PAD + overflow;
  const VH = H + 900;
  const X = (wall: WallId, x: Mm) => (offsets.get(wall) ?? 0) + x;
  const Y = (z: Mm) => 450 + (H - z);
  const shortages = issues.filter((i) => i.severity === "error" && i.wall && i.shortage && (i.code === "wall_overflow" || i.code === "module_outside_wall"));

  const order: SceneBox["kind"][] = ["apron", "window", "door", "boiler", "module", "countertop", "sink", "appliance", "utility"];
  const boxes = scene.filter((b) => offsets.has(b.wall)).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));

  return (
    <svg viewBox={`0 0 ${W} ${VH}`} className="h-auto w-full select-none" role="img" aria-label="Развёртка стен кухни">
      <defs>
        <pattern id="kc-hatch" width="60" height="60" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="60" height="60" fill="#FDF2F0" />
          <line x1="0" y1="0" x2="0" y2="60" stroke="#E6A39A" strokeWidth="14" />
        </pattern>
      </defs>
      {walls.map((w) => {
        const wallIssue = issues.some((i) => i.severity === "error" && i.wall === w.id);
        return (
          <g key={w.id}>
            <rect x={X(w.id, 0)} y={Y(H)} width={w.length} height={H} fill="#FAFAF7" stroke={wallIssue ? RED : "#9AA3B2"} strokeWidth={wallIssue ? 14 : 8} />
            <line x1={X(w.id, 0)} y1={Y(0)} x2={X(w.id, w.length)} y2={Y(0)} stroke={NAVY} strokeWidth={20} />
            <text x={X(w.id, w.length / 2)} y={Y(0) + 300} fontSize={150} fontWeight={700} fill={NAVY} textAnchor="middle">
              Стена {w.id} · {w.length} мм
            </text>
          </g>
        );
      })}

      {boxes.map((b) => {
        const x = X(b.wall, b.x);
        const y = Y(b.z + b.height);
        const isSel = selected === b.id;
        const stroke = b.conflict ? RED : isSel ? "#D4A017" : b.kind === "window" ? "#2E6DA4" : NAVY;
        const sw = b.conflict || isSel ? 22 : 8;
        if (b.kind === "utility") {
          return <circle key={b.id} cx={x} cy={Y(b.z)} r={45} fill={b.color} opacity={0.8} />;
        }
        if (b.kind === "boiler") {
          const zoneTop = b.z + b.height;
          return (
            <g key={b.id}>
              <rect x={x} y={Y(zoneTop)} width={b.width} height={zoneTop} fill="url(#kc-hatch)" stroke={RED} strokeDasharray="60 40" strokeWidth={8} opacity={0.8} />
              <rect x={x} y={y} width={b.width} height={b.height} fill={b.color} stroke={NAVY} strokeWidth={8} />
              <text x={x + b.width / 2} y={y + b.height / 2} fontSize={100} textAnchor="middle" fill={NAVY}>{b.label}</text>
              <text x={x + b.width / 2} y={Y(400)} fontSize={90} textAnchor="middle" fill={RED}>техзона</text>
            </g>
          );
        }
        return (
          <g key={b.id} onClick={b.kind === "module" && onSelect ? () => onSelect(b.id) : undefined} className={b.kind === "module" ? "cursor-pointer" : undefined}>
            <rect
              x={x}
              y={y}
              width={Math.max(b.width, 1)}
              height={Math.max(b.height, 8)}
              fill={b.conflict && b.kind === "module" ? mix(b.color) : b.color}
              stroke={b.kind === "apron" || b.kind === "countertop" ? "#BDB6AA" : stroke}
              strokeWidth={b.kind === "apron" ? 4 : sw}
              strokeDasharray={b.tentative ? "50 35" : undefined}
              opacity={b.kind === "apron" ? 0.55 : 1}
            />
            {b.kind === "module" && (
              <>
                {b.edge && <rect x={x + 6} y={y + 6} width={Math.max(0, b.width - 12)} height={12} fill={b.edge} />}
                {b.width >= 300 && b.height >= 300 && (
                  <text x={x + b.width / 2} y={y + Math.min(b.height / 2, 380)} fontSize={b.width < 450 ? 70 : 85} textAnchor="middle" fill={contrast(b.color)}>
                    {short(b.label, b.width)}
                  </text>
                )}
                <text x={x + b.width / 2} y={y + Math.min(b.height / 2, 380) + 120} fontSize={90} fontWeight={600} textAnchor="middle" fill={contrast(b.color)}>
                  {b.width}
                </text>
              </>
            )}
            {b.kind === "window" && (
              <text x={x + b.width / 2} y={y + b.height / 2} fontSize={100} textAnchor="middle" fill="#2E6DA4">
                Окно {b.width}×{b.height}
              </text>
            )}
            {b.kind === "appliance" && b.height > 150 && b.width > 300 && (
              <text x={x + b.width / 2} y={y + b.height / 2 + 30} fontSize={80} textAnchor="middle" fill="#fff">{b.label}</text>
            )}
          </g>
        );
      })}

      {/* Height marks: worktop and sill. */}
      <g fontSize={80} fill="#555">
        <text x={60} y={Y(heights.worktop) + 25}>{heights.worktop}</text>
        <line x1={PAD - 60} y1={Y(heights.worktop)} x2={PAD} y2={Y(heights.worktop)} stroke="#555" strokeWidth={6} />
        <text x={60} y={Y(heights.wallBottom) + 25}>{heights.wallBottom}</text>
        <line x1={PAD - 60} y1={Y(heights.wallBottom)} x2={PAD} y2={Y(heights.wallBottom)} stroke="#555" strokeWidth={6} />
      </g>

      {/* One label per wall: how far modules stick out past its end. */}
      {walls.map((wall) => {
        const out = Math.max(0, ...shortages.filter((i) => i.wall === wall.id && i.code === "module_outside_wall").map((i) => i.shortage ?? 0));
        const short = Math.max(0, ...shortages.filter((i) => i.wall === wall.id && i.code === "wall_overflow").map((i) => i.shortage ?? 0));
        const value = Math.max(out, short);
        if (!value) return null;
        const x = X(wall.id, wall.length);
        return (
          <g key={`short-${wall.id}`}>
            <line x1={x} y1={Y(H) + 40} x2={x} y2={Y(0)} stroke={RED} strokeWidth={10} strokeDasharray="40 30" />
            <text x={x} y={Y(H) - 60} fontSize={120} fontWeight={700} textAnchor="end" fill={RED}>
              не помещается {value} мм
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Top view of the room with the base and wall runs. */
export function PlanView({ cfg, scene, selected, onSelect }: { cfg: KitchenConfig; scene: SceneBox[]; selected?: string | null; onSelect?: (id: string) => void }) {
  const lenA = cfg.walls.find((w) => w.id === "A")?.length ?? 3000;
  const lenB = cfg.walls.find((w) => w.id === "B")?.length ?? 2400;
  const lenC = cfg.walls.find((w) => w.id === "C")?.length ?? 0;
  const roomW = lenA;
  const roomH = cfg.walls.length > 1 ? lenB : 2400;
  const P = 300;
  const pt = (wall: WallId, x: Mm, d: Mm): [Mm, Mm] => {
    if (wall === "A") return [P + x, P + d];
    if (wall === "B") return [P + lenA - d, P + x];
    return [P + lenA - x, P + lenB - d];
  };
  const rect = (wall: WallId, x: Mm, w: Mm, depth: Mm) => {
    const a = pt(wall, x, 0);
    const b = pt(wall, x + w, depth);
    return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) };
  };
  const draw = scene.filter((b) => b.kind === "module" || b.kind === "window" || b.kind === "door" || b.kind === "boiler");

  return (
    <svg viewBox={`0 0 ${roomW + 2 * P} ${roomH + 2 * P}`} className="h-auto w-full" role="img" aria-label="План кухни сверху">
      <rect x={P} y={P} width={roomW} height={roomH} fill="#FAFAF7" stroke="#9AA3B2" strokeWidth={10} strokeDasharray={cfg.walls.length < 3 ? "0" : undefined} />
      {cfg.walls.map((w) => {
        const [x1, y1] = pt(w.id, 0, 0);
        const [x2, y2] = pt(w.id, w.length, 0);
        const [lx, ly] = pt(w.id, w.length / 2, -170);
        return (
          <g key={w.id}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={NAVY} strokeWidth={40} />
            <text x={lx} y={ly} fontSize={130} fontWeight={700} textAnchor="middle" dominantBaseline="middle" fill={NAVY}>{w.id}</text>
          </g>
        );
      })}
      {draw
        .filter((b) => b.layer !== "wall" && b.layer !== "mezzanine")
        .map((b) => {
          const depth = b.kind === "window" || b.kind === "door" ? 60 : b.depth || 300;
          const r = rect(b.wall, b.x, b.width, depth);
          const fill = b.kind === "window" ? "#2E6DA4" : b.kind === "door" ? "#B9A48A" : b.kind === "boiler" ? "url(#kc-hatch-plan)" : b.color;
          return (
            <rect key={b.id} x={r.x} y={r.y} width={r.w} height={r.h} fill={fill} stroke={b.conflict ? RED : selected === b.id ? "#D4A017" : NAVY} strokeWidth={b.conflict || selected === b.id ? 24 : 8} onClick={b.kind === "module" && onSelect ? () => onSelect(b.id) : undefined} />
          );
        })}
      <defs>
        <pattern id="kc-hatch-plan" width="60" height="60" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="60" height="60" fill="#FDF2F0" />
          <line x1="0" y1="0" x2="0" y2="60" stroke="#E6A39A" strokeWidth="14" />
        </pattern>
      </defs>
      {lenC === 0 && cfg.walls.length === 1 && <text x={P + roomW / 2} y={P + roomH / 2} fontSize={120} textAnchor="middle" fill="#9AA3B2">прямая кухня</text>}
    </svg>
  );
}

function contrast(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const l = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return l > 150 ? NAVY : "#FFFFFF";
}

function mix(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const c = (s: number) => Math.round(((n >> s) & 255) * 0.5 + 0xf5 * 0.5);
  return `rgb(${c(16)},${c(8) * 0.75},${c(0) * 0.75})`;
}

function short(label: string, width: Mm) {
  const max = Math.floor(width / 55);
  return label.length > max ? `${label.slice(0, Math.max(3, max - 1))}…` : label;
}
