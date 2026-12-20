import type { ReactNode } from "react";
import { PixelIcon } from "./pixel/PixelIcon";

/** Every top-level destination. Mobile shows a subset, desktop shows another subset. */
export type AppTab = "dashboard" | "quests" | "calendar" | "stats" | "journey" | "trophies" | "friends";

interface TabDef {
  id: AppTab;
  label: string;
  icon: string;
}

/** Bottom tab bar below 768 px. */
export const MOBILE_TABS: readonly TabDef[] = [
  { id: "quests", label: "Quests", icon: "scroll" },
  { id: "calendar", label: "Calendar", icon: "calendar" },
  { id: "stats", label: "Stats", icon: "chart" },
  { id: "journey", label: "Journey", icon: "map" },
  { id: "friends", label: "Friends", icon: "friends" },
];

/** Top navigation bar at 768 px and above. */
export const DESKTOP_TABS: readonly TabDef[] = [
  { id: "dashboard", label: "Dashboard", icon: "home" },
  { id: "quests", label: "Quests", icon: "scroll" },
  { id: "calendar", label: "Calendar", icon: "calendar" },
  { id: "journey", label: "Lifetime Journey", icon: "map" },
  { id: "trophies", label: "Trophies", icon: "trophy" },
  { id: "friends", label: "Friends", icon: "friends" },
];

/**
 * `responsive`: mobile layout below 768 px and the desktop layout at 768 px and above.
 * `mobile`: the phone layout at every width, centered in a phone-sized column on large screens.
 */
export type ShellLayout = "responsive" | "mobile";

export interface AppShellProps {
  children: ReactNode;
  sidebar?: ReactNode;
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  bell?: ReactNode;
  themeToggle?: ReactNode;
  syncBadge?: ReactNode;
  account?: ReactNode;
  /** Extra header controls, such as the sound toggle and the layout switch. */
  extraControls?: ReactNode;
  /** Player HUD (avatar, hearts, XP bar) shown under the header. */
  hud?: ReactNode;
  /** Small red count on a tab, such as incoming friend requests. */
  badges?: Partial<Record<AppTab, number>>;
  layout?: ShellLayout;
}

const TITLE = "HABIT IN PIXELS";

export function AppShell({
  children,
  sidebar,
  activeTab,
  onTabChange,
  bell,
  themeToggle,
  syncBadge,
  account,
  extraControls,
  hud,
  badges,
  layout = "responsive",
}: AppShellProps) {
  const phone = layout === "mobile";
  /** Picks the class set for the current layout. */
  const r = (phoneCls: string, responsiveCls: string) => (phone ? phoneCls : responsiveCls);

  return (
    <div className={`min-h-screen font-sans text-ink ${r("bg-[#3b2a1e] dark:bg-black", "bg-page")}`}>
      <div className={r("relative mx-auto min-h-screen max-w-[480px] bg-page shadow-[0_0_0_6px_var(--color-frame)]", "")}>
        {/* Compact header: below 768 px, or always in phone layout. */}
        <header
          className={`sticky top-0 z-30 flex items-center justify-between gap-2 border-b-[6px] border-frame bg-card px-2.5 py-2 ${r("", "md:hidden")}`}
        >
          {/* Two stacked lines so the full name fits next to the header buttons on small phones. */}
          <h1 aria-label={TITLE} className="flex min-w-0 items-center gap-2 font-pixel text-[12px] leading-[1.35] text-ink">
            <PixelIcon icon="star" size={22} className="shrink-0 text-[#d98e1f]" />
            <span aria-hidden className="flex flex-col whitespace-nowrap">
              <span>HABIT IN</span>
              <span className="text-[#d98e1f]">PIXELS</span>
            </span>
          </h1>
          <div className="flex shrink-0 items-center gap-1">
            {extraControls}
            {bell}
            {themeToggle}
            {syncBadge}
          </div>
        </header>

        {/* Desktop top navigation: 768 px and above, responsive layout only. */}
        {phone ? null : (
          <nav
            aria-label="Primary"
            className="sticky top-0 z-30 hidden md:flex items-center gap-4 border-b-[6px] border-frame bg-card px-6 py-3"
          >
            <span className="flex items-center gap-2 font-pixel text-base text-ink">
              <PixelIcon icon="star" size={22} className="text-[#d98e1f]" />
              {TITLE}
            </span>
            <ul className="flex flex-1 flex-wrap items-center gap-2">
              {DESKTOP_TABS.map((tab) => (
                <li key={tab.id}>
                  <NavButton
                    active={tab.id === activeTab}
                    onClick={() => onTabChange(tab.id)}
                    variant="desktop"
                    badge={badges?.[tab.id]}
                  >
                    {tab.label}
                  </NavButton>
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-2">
              {extraControls}
              {bell}
              {themeToggle}
              {account}
              {syncBadge}
            </div>
          </nav>
        )}

        {hud}

        <div className={r("", "md:flex md:items-start")}>
          {sidebar ? (
            <aside
              className={`border-b-[6px] border-frame bg-card p-3 ${r(
                "",
                "md:sticky md:top-[4.5rem] md:w-72 md:shrink-0 md:self-start md:border-b-0 md:border-r-[6px] md:p-4",
              )}`}
            >
              {sidebar}
            </aside>
          ) : null}

          <main className={`@container min-w-0 flex-1 p-3 pb-28 ${r("", "md:p-6 md:pb-6")}`}>{children}</main>
        </div>

        {/* Bottom tab bar: below 768 px, or always in phone layout. */}
        <nav
          aria-label="Primary"
          className={`fixed bottom-0 z-30 grid grid-cols-5 gap-1 border-t-[6px] border-frame bg-[color-mix(in_srgb,var(--color-frame)_35%,var(--color-card))] px-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] pt-1 ${r(
            "left-1/2 w-full max-w-[480px] -translate-x-1/2",
            "inset-x-0 md:hidden",
          )}`}
        >
          {MOBILE_TABS.map((tab) => (
            <NavButton
              key={tab.id}
              active={tab.id === activeTab}
              onClick={() => onTabChange(tab.id)}
              variant="mobile"
              icon={tab.icon}
              badge={badges?.[tab.id]}
            >
              {tab.label}
            </NavButton>
          ))}
        </nav>
      </div>
    </div>
  );
}

interface NavButtonProps {
  active: boolean;
  onClick: () => void;
  variant: "mobile" | "desktop";
  icon?: string;
  badge?: number;
  children: ReactNode;
}

function NavButton({ active, onClick, variant, icon, badge, children }: NavButtonProps) {
  const base =
    variant === "mobile"
      ? "flex min-h-14 flex-col items-center justify-center gap-1.5 overflow-hidden border-4 border-frame px-0.5 py-2 font-pixel text-[9px] tracking-normal transition-transform"
      : "border-4 border-frame px-3 py-2 font-pixel text-[13px]";
  const state = active
    ? variant === "mobile"
      ? "-translate-y-1 bg-card text-ink shadow-[0_4px_0_0_var(--color-progress)]"
      : "bg-progress text-card"
    : "bg-page text-ink opacity-90";

  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={`relative ${base} ${state}`}
    >
      {icon ? <PixelIcon icon={icon} size={22} /> : null}
      {children}
      {badge ? (
        <span
          aria-label={`${badge} new`}
          className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center bg-[#e03131] px-0.5 font-pixel text-[8px] text-white"
        >
          {badge > 9 ? "9+" : badge}
        </span>
      ) : null}
    </button>
  );
}
