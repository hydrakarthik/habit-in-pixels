import type { ReactNode } from "react";

export type PixelFrameVariant = "wood" | "parchment";

export interface PixelFrameProps {
  /** `wood` for an oak or bronze beveled panel. `parchment` for a flat paper panel with a pixel drop shadow. */
  variant?: PixelFrameVariant;
  className?: string;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<PixelFrameVariant, string> = {
  wood: "border-[6px] border-frame bg-card [box-shadow:inset_0_0_0_2px_var(--color-page),inset_0_0_0_4px_var(--color-frame)]",
  parchment: "border-4 border-frame bg-page shadow-[6px_6px_0_0_var(--color-frame)]",
};

/** Pixel-bordered panel that wraps cards, modals, and sections. */
export function PixelFrame({ variant = "wood", className = "", children }: PixelFrameProps) {
  return (
    <div data-variant={variant} className={`p-3 ${VARIANT_CLASSES[variant]} ${className}`}>
      {children}
    </div>
  );
}
