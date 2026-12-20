/**
 * 8x8 pixel-art icons. Each sprite is a list of rows; `#` marks a filled pixel.
 * The icon draws in `currentColor`, so the surrounding text color sets its tint.
 */
const GRID = 8;

import { HABIT_ICONS, type HabitIconKey } from "./habitIcons";
import { PixelSprite } from "./PixelSprite";

/** Single-color UI sprites. Colored habit icons live in habitIcons.ts. */
const SPRITES = {
  star: [
    "...##...",
    "...##...",
    "########",
    ".######.",
    "..####..",
    ".##..##.",
    ".#....#.",
    "........",
  ],
  // UI sprites below are for navigation and controls, not the habit icon picker.
  scroll: [
    ".######.",
    "#......#",
    ".#.##.#.",
    ".#....#.",
    ".#.##.#.",
    ".#....#.",
    "#......#",
    ".######.",
  ],
  calendar: [
    ".#....#.",
    "########",
    "#......#",
    "#.#.#.##",
    "#......#",
    "#.#.#..#",
    "#......#",
    "########",
  ],
  chart: [
    "......##",
    "......##",
    "...##.##",
    "...##.##",
    "##.##.##",
    "##.##.##",
    "##.##.##",
    "########",
  ],
  map: [
    "##..##..",
    "#.##.###",
    "#.#..#.#",
    "#.#.##.#",
    "#..##..#",
    "###.##.#",
    "..##..##",
    "........",
  ],
  friends: [
    "........",
    ".##..##.",
    ".##..##.",
    "........",
    "###..###",
    "###..###",
    "###..###",
    "........",
  ],
  trophy: [
    "########",
    "#.####.#",
    "#.####.#",
    ".######.",
    "..####..",
    "...##...",
    "..####..",
    ".######.",
  ],
  home: [
    "...##...",
    "..####..",
    ".######.",
    "########",
    ".##..##.",
    ".##..##.",
    ".######.",
    "........",
  ],
  bell: [
    "...##...",
    "..####..",
    ".######.",
    ".######.",
    ".######.",
    "########",
    "........",
    "...##...",
  ],
  sound: [
    "...#....",
    "..##..#.",
    "####.#.#",
    "####.#.#",
    "####.#.#",
    "..##..#.",
    "...#....",
    "........",
  ],
  mute: [
    "...#....",
    "..##....",
    "####.#.#",
    "####..#.",
    "####.#.#",
    "..##....",
    "...#....",
    "........",
  ],
  sun: [
    "#..##..#",
    ".#....#.",
    "..####..",
    "#.####.#",
    "#.####.#",
    "..####..",
    ".#....#.",
    "#..##..#",
  ],
  moon: [
    "..####..",
    ".###....",
    "###.....",
    "###.....",
    "###.....",
    "###....#",
    ".######.",
    "..####..",
  ],
  phone: [
    ".######.",
    ".#....#.",
    ".#....#.",
    ".#....#.",
    ".#....#.",
    ".#....#.",
    ".######.",
    ".##.###.",
  ],
  monitor: [
    "########",
    "#......#",
    "#......#",
    "#......#",
    "########",
    "...##...",
    "..####..",
    "........",
  ],
} as const satisfies Record<string, readonly string[]>;

export type SpriteKey = keyof typeof SPRITES;

export type PixelIconKey = HabitIconKey;

/** Keys a habit icon can use, in picker order. Unknown keys render the `star` fallback. */
export const PIXEL_ICON_KEYS = Object.keys(HABIT_ICONS) as readonly PixelIconKey[];

const has = (obj: object, key: string) => Object.prototype.hasOwnProperty.call(obj, key);

export function isPixelIconKey(icon: string): icon is PixelIconKey {
  return has(HABIT_ICONS, icon);
}

/** Display name of a habit icon, such as "Water" for `droplet`. */
export function habitIconLabel(icon: string): string {
  return isPixelIconKey(icon) ? HABIT_ICONS[icon].label : icon;
}

/** Resolves an icon key to a colored habit icon or a UI sprite, using `star` for unknown keys. */
export function resolvePixelIcon(icon: string): PixelIconKey | SpriteKey {
  if (isPixelIconKey(icon)) return icon;
  return has(SPRITES, icon) ? (icon as SpriteKey) : "star";
}

/** Builds one SVG path with a 1x1 square per filled pixel. */
export function spritePath(rows: readonly string[]): string {
  let d = "";
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      if (row[x] === "#") {
        d += `M${x} ${y}h1v1h-1z`;
      }
    }
  });
  return d;
}

export interface PixelIconProps {
  /** Habit icon key, such as 'dumbbell'. Unknown keys render a star. */
  icon: string;
  /** Rendered width and height in CSS pixels. */
  size?: number;
  /** Accessible name. Omit for decorative icons next to visible text. */
  label?: string;
  className?: string;
}

export function PixelIcon({ icon, size = 32, label, className = "" }: PixelIconProps) {
  const key = resolvePixelIcon(icon);
  if (isPixelIconKey(key)) {
    const def = HABIT_ICONS[key];
    return (
      <PixelSprite
        rows={def.rows}
        palette={def.palette}
        size={size}
        label={label}
        dataIcon={key}
        className={className}
      />
    );
  }
  const d = spritePath(SPRITES[key]);

  return (
    <svg
      viewBox={`0 0 ${GRID} ${GRID}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-icon={key}
      className={`pixelated shrink-0 ${className}`}
    >
      <path d={d} fill="currentColor" />
    </svg>
  );
}
