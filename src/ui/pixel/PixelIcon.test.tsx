import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { HABIT_ICONS } from "./habitIcons";
import { PIXEL_ICON_KEYS, PixelIcon, isPixelIconKey, resolvePixelIcon, spritePath } from "./PixelIcon";

describe("PixelIcon", () => {
  it("renders each known habit icon key with its own sprite", () => {
    for (const key of ["dumbbell", "droplet", "book", "flame", "lotus"]) {
      const markup = renderToStaticMarkup(<PixelIcon icon={key} />);
      expect(markup).toContain(`data-icon="${key}"`);
    }
  });

  it("falls back to the star sprite for an unknown icon key", () => {
    expect(resolvePixelIcon("unknown-key")).toBe("star");
    expect(resolvePixelIcon("__proto__")).toBe("star");
    expect(renderToStaticMarkup(<PixelIcon icon="unknown-key" />)).toContain('data-icon="star"');
  });

  it("exposes a label as an image role and hides decorative icons from assistive tech", () => {
    const labelled = renderToStaticMarkup(<PixelIcon icon="book" label="Read" />);
    expect(labelled).toContain('role="img"');
    expect(labelled).toContain('aria-label="Read"');
    expect(labelled).not.toContain("aria-hidden");

    const decorative = renderToStaticMarkup(<PixelIcon icon="book" />);
    expect(decorative).toContain('aria-hidden="true"');
    expect(decorative).not.toContain("role=");
  });

  it("uses the requested size and an 8x8 pixel grid", () => {
    const markup = renderToStaticMarkup(<PixelIcon icon="flame" size={48} />);
    expect(markup).toContain('width="48"');
    expect(markup).toContain('height="48"');
    expect(markup).toContain('viewBox="0 0 8 8"');
  });

  it("builds one unit square per filled pixel", () => {
    expect(spritePath(["#.", ".#"])).toBe("M0 0h1v1h-1zM1 1h1v1h-1z");
    expect(spritePath(["..", ".."])).toBe("");
  });

  it("accepts the habit icon keys and rejects UI-only sprites", () => {
    expect(isPixelIconKey("lotus")).toBe(true);
    expect(isPixelIconKey("pickaxe")).toBe(true);
    expect(isPixelIconKey("star")).toBe(false);
    expect(isPixelIconKey("__proto__")).toBe(false);
  });

  it("has 25 colored habit icons, each a clean 8x8 grid with defined colors", () => {
    expect(PIXEL_ICON_KEYS).toHaveLength(25);
    for (const key of PIXEL_ICON_KEYS) {
      const { rows, palette } = HABIT_ICONS[key];
      expect(rows, key).toHaveLength(8);
      for (const row of rows) {
        expect(row.length, `${key}: "${row}"`).toBe(8);
        for (const ch of row) {
          if (ch !== ".") expect(palette, `${key} uses "${ch}"`).toHaveProperty(ch);
        }
      }
      const used = new Set(rows.join("").replace(/\./g, ""));
      expect(used.size, key).toBeGreaterThanOrEqual(2);
    }
  });

  it("renders water in blue and fire in red", () => {
    expect(renderToStaticMarkup(<PixelIcon icon="droplet" />)).toContain('fill="#339af0"');
    expect(renderToStaticMarkup(<PixelIcon icon="flame" />)).toContain('fill="#e03131"');
  });
});
