export interface SegmentedXpBarProps {
  /** XP earned so far in the current level. */
  value: number;
  /** XP needed to finish the current level. */
  max: number;
  /** Number of blocks in the bar. */
  segments?: number;
  /** Shows "value / max XP" above the bar in the pixel font. */
  showValue?: boolean;
  /** Accessible name for the progress bar. */
  label?: string;
  className?: string;
}

/**
 * Number of filled blocks for a value out of a maximum. A block fills only when
 * its share of the bar is fully earned, so 1,250 of 1,500 with 10 blocks fills 8.
 */
export function filledSegmentCount(value: number, max: number, segments: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0 || segments <= 0) {
    return 0;
  }
  const ratio = Math.min(Math.max(value / max, 0), 1);
  return Math.floor(ratio * segments);
}

/** Segmented XP bar that fills from the emerald/forest start color to the amber/light amber end color. */
export function SegmentedXpBar({
  value,
  max,
  segments = 10,
  showValue = false,
  label = "XP progress",
  className = "",
}: SegmentedXpBarProps) {
  const count = Math.max(1, Math.trunc(segments));
  const filled = filledSegmentCount(value, max, count);
  const valueText = `${value.toLocaleString("en-US")} / ${max.toLocaleString("en-US")} XP`;

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      {showValue ? <span className="font-pixel text-xs text-ink">{valueText}</span> : null}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={valueText}
        className="flex gap-0.5 border-4 border-frame bg-card p-0.5"
      >
        {Array.from({ length: count }, (_, index) => {
          const isFilled = index < filled;
          // Fill color moves from the start token at the left edge to the end token at the right edge.
          const position = count > 1 ? (index / (count - 1)) * 100 : 0;
          return (
            <span
              key={index}
              data-filled={isFilled ? "true" : "false"}
              className={`h-4 flex-1 ${isFilled ? "" : "bg-page"}`}
              style={
                isFilled
                  ? {
                      backgroundColor: `color-mix(in srgb, var(--color-xp-end) ${position}%, var(--color-xp-start))`,
                    }
                  : undefined
              }
            />
          );
        })}
      </div>
    </div>
  );
}
