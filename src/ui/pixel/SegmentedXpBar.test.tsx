import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SegmentedXpBar, filledSegmentCount } from "./SegmentedXpBar";

function countFilled(markup: string): number {
  return markup.split('data-filled="true"').length - 1;
}

describe("filledSegmentCount", () => {
  it("fills whole blocks only for the earned share", () => {
    expect(filledSegmentCount(1250, 1500, 10)).toBe(8);
    expect(filledSegmentCount(0, 1500, 10)).toBe(0);
    expect(filledSegmentCount(1500, 1500, 10)).toBe(10);
  });

  it("clamps values outside the range", () => {
    expect(filledSegmentCount(-50, 100, 10)).toBe(0);
    expect(filledSegmentCount(250, 100, 10)).toBe(10);
  });

  it("returns zero for an empty or invalid maximum", () => {
    expect(filledSegmentCount(10, 0, 10)).toBe(0);
    expect(filledSegmentCount(10, Number.NaN, 10)).toBe(0);
    expect(filledSegmentCount(Number.POSITIVE_INFINITY, 100, 10)).toBe(0);
  });
});

describe("SegmentedXpBar", () => {
  it("renders the filled block count for the XP progress", () => {
    const markup = renderToStaticMarkup(<SegmentedXpBar value={1250} max={1500} />);
    expect(countFilled(markup)).toBe(8);
    expect(markup.match(/data-filled="false"/g)).toHaveLength(2);
  });

  it("exposes the progress through progressbar attributes", () => {
    const markup = renderToStaticMarkup(<SegmentedXpBar value={1250} max={1500} label="Level XP" />);
    expect(markup).toContain('role="progressbar"');
    expect(markup).toContain('aria-label="Level XP"');
    expect(markup).toContain('aria-valuenow="1250"');
    expect(markup).toContain('aria-valuemax="1500"');
  });

  it("shows the XP numbers in the pixel font when showValue is set", () => {
    const withValue = renderToStaticMarkup(<SegmentedXpBar value={1250} max={1500} showValue />);
    expect(withValue).toContain("1,250 / 1,500 XP");
    expect(withValue).toContain("font-pixel");

    const withoutValue = renderToStaticMarkup(<SegmentedXpBar value={1250} max={1500} />);
    expect(withoutValue).not.toContain('class="font-pixel');
  });

  it("colors filled blocks with the theme XP gradient tokens", () => {
    const markup = renderToStaticMarkup(<SegmentedXpBar value={1500} max={1500} segments={4} />);
    expect(markup).toContain("color-mix(in srgb, var(--color-xp-end) 0%, var(--color-xp-start))");
    expect(markup).toContain("color-mix(in srgb, var(--color-xp-end) 100%, var(--color-xp-start))");
  });
});
