// The small interface icons, one family: 24-unit grid, 1.75 stroke, round
// ends — the same as the admin and category sets. They size to the text
// beside them (1em) unless a class says otherwise.
type IconProps = { className?: string };

function Glyph({ d, className = "h-[1.1em] w-[1.1em]" }: IconProps & { d: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className={`inline-block shrink-0 align-[-0.18em] ${className}`}>
      <path d={d} stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export const ArrowRight = (p: IconProps) => <Glyph d="M5 12h14m-6-6 6 6-6 6" {...p} />;
export const ArrowLeft = (p: IconProps) => <Glyph d="M19 12H5m6-6-6 6 6 6" {...p} />;
export const Check = (p: IconProps) => <Glyph d="m5 12.5 4.5 4.5L19 7.5" {...p} />;
export const Close = (p: IconProps) => <Glyph d="m6 6 12 12M18 6 6 18" {...p} />;
export const Grip = (p: IconProps) => (
  <Glyph d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" {...p} />
);
