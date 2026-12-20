import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PixelFrame } from "./PixelFrame";

describe("PixelFrame", () => {
  it("defaults to the wood variant and renders its children", () => {
    const markup = renderToStaticMarkup(
      <PixelFrame>
        <p>Quest board</p>
      </PixelFrame>,
    );
    expect(markup).toContain('data-variant="wood"');
    expect(markup).toContain("border-[6px]");
    expect(markup).toContain("<p>Quest board</p>");
  });

  it("renders the parchment variant with a flat border and pixel drop shadow", () => {
    const markup = renderToStaticMarkup(<PixelFrame variant="parchment">Scroll</PixelFrame>);
    expect(markup).toContain('data-variant="parchment"');
    expect(markup).toContain("shadow-[6px_6px_0_0_var(--color-frame)]");
    expect(markup).not.toContain("border-[6px]");
  });

  it("appends the caller class name to the variant classes", () => {
    const markup = renderToStaticMarkup(<PixelFrame className="max-w-md">Card</PixelFrame>);
    expect(markup).toContain("max-w-md");
  });
});
