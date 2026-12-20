import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AppShell, DESKTOP_TABS, MOBILE_TABS } from "./AppShell";

function renderShell(activeTab: "quests" | "journey" = "quests") {
  return renderToStaticMarkup(
    <AppShell
      activeTab={activeTab}
      onTabChange={() => {}}
      bell={<span>BELL</span>}
      themeToggle={<span>THEME</span>}
      syncBadge={<span>SYNC</span>}
      account={<span>ACCOUNT</span>}
      sidebar={<div>SIDEBAR</div>}
    >
      <p>MAIN PANEL</p>
    </AppShell>,
  );
}

/** Returns the markup of the first element matching the opening tag pattern. */
function section(markup: string, tag: "header" | "nav", classFragment: string): string {
  const pattern = new RegExp(`<${tag}[^>]*class="[^"]*${classFragment}[^"]*"[^>]*>[\\s\\S]*?</${tag}>`);
  const match = markup.match(pattern);
  if (!match) throw new Error(`No <${tag}> containing "${classFragment}"`);
  return match[0];
}

describe("AppShell", () => {
  it("shows the compact mobile header only below the md breakpoint", () => {
    const markup = renderShell();
    const header = section(markup, "header", "md:hidden");

    expect(header).toContain('aria-label="HABIT IN PIXELS"');
    expect(header).toContain("BELL");
    expect(header).toContain("THEME");
    expect(header).toContain("SYNC");
    expect(header).not.toContain("ACCOUNT");
  });

  it("renders the fixed bottom tab bar with Quests, Calendar, Stats, Journey, and Friends below 768 px", () => {
    const bottomBar = section(renderShell(), "nav", "fixed");

    expect(bottomBar).toContain("md:hidden");
    expect(MOBILE_TABS.map((tab) => tab.label)).toEqual(["Quests", "Calendar", "Stats", "Journey", "Friends"]);
    for (const tab of MOBILE_TABS) {
      expect(bottomBar).toContain(`>${tab.label}</button>`);
    }
    expect(bottomBar).not.toContain("Dashboard");
  });

  it("renders the desktop top navigation only at 768 px and above", () => {
    const markup = renderShell();
    const desktopNav = section(markup, "nav", "hidden md:flex");

    expect(desktopNav).toContain("BELL");
    expect(desktopNav).toContain("THEME");
    expect(desktopNav).toContain("ACCOUNT");
    expect(desktopNav).toContain("SYNC");
    expect(DESKTOP_TABS.map((tab) => tab.label)).toEqual([
      "Dashboard",
      "Quests",
      "Calendar",
      "Lifetime Journey",
      "Trophies",
      "Friends",
    ]);
    for (const tab of DESKTOP_TABS) {
      expect(desktopNav).toContain(`>${tab.label}</button>`);
    }
    expect(desktopNav).not.toContain("Stats");
  });

  it("marks the active destination with aria-current in both navigation bars", () => {
    const markup = renderShell("journey");

    expect(markup).toMatch(/aria-current="page" class="[^"]*">Lifetime Journey<\/button>/);
    expect(markup).toMatch(/aria-current="page" class="[^"]*">(<svg[\s\S]*?<\/svg>)?Journey<\/button>/);
    expect(markup).not.toMatch(/aria-current="page" class="[^"]*">Quests<\/button>/);
  });

  it("places the sidebar and main panel side by side at md and above", () => {
    const markup = renderShell();

    expect(markup).toContain("md:flex md:items-start");
    expect(markup).toContain("SIDEBAR");
    expect(markup).toContain("MAIN PANEL");
    expect(markup).toMatch(/<aside[^>]*md:w-72[^>]*>[\s\S]*?SIDEBAR/);
  });
});

describe("AppShell phone layout", () => {
  it("shows the compact header and bottom tab bar at every width and omits the desktop nav", () => {
    const markup = renderToStaticMarkup(
      <AppShell activeTab="quests" onTabChange={() => {}} layout="mobile">
        <p>MAIN</p>
      </AppShell>,
    );
    expect(markup).not.toContain("md:hidden");
    expect(markup).not.toContain("hidden md:flex");
    for (const tab of MOBILE_TABS) expect(markup).toContain(`${tab.label}</button>`);
    expect(markup).toContain("max-w-[480px]");
  });
});
