/**
 * Multi-color pixel sprite. Each row is a string; each character maps to a color in `palette`.
 * `.` (or any character missing from the palette) is transparent.
 */
export interface PixelSpriteProps {
  rows: readonly string[];
  palette: Readonly<Record<string, string>>;
  size?: number;
  label?: string;
  className?: string;
  /** Written to `data-icon`, for tests and styling hooks. */
  dataIcon?: string;
}

export function PixelSprite({ rows, palette, size = 32, label, className = "", dataIcon }: PixelSpriteProps) {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const byColor = new Map<string, string>();
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const color = palette[row[x]];
      if (!color) continue;
      byColor.set(color, `${byColor.get(color) ?? ""}M${x} ${y}h1v1h-1z`);
    }
  });

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={size}
      height={(size * h) / w}
      shapeRendering="crispEdges"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-icon={dataIcon}
      className={`pixelated shrink-0 ${className}`}
    >
      {[...byColor].map(([color, d]) => (
        <path key={color} d={d} fill={color} />
      ))}
    </svg>
  );
}
