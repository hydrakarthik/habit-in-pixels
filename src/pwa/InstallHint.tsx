import { needsHomeScreenHint } from "./homeScreenHint";

interface InstallHintProps {
  onDismiss: () => void;
}

/**
 * Pixel-styled prompt asking iOS Safari users to add the app to their Home Screen
 * before enabling notifications. Renders nothing when the hint does not apply.
 */
export function InstallHint({ onDismiss }: InstallHintProps) {
  if (!needsHomeScreenHint()) return null;

  return (
    <section
      role="region"
      aria-labelledby="install-hint-heading"
      className="rounded-lg border-4 border-frame bg-card p-4 text-ink shadow-[4px_4px_0_0_var(--frame)]"
    >
      <h2 id="install-hint-heading" className="font-pixel text-xs leading-relaxed">
        Install Habit in Pixels
      </h2>
      <p className="mt-3 text-sm">
        Add Habit in Pixels to your Home Screen first, then enable notifications.
      </p>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
        <li>Tap the Share button in Safari.</li>
        <li>Choose Add to Home Screen.</li>
      </ol>
      <button
        type="button"
        onClick={onDismiss}
        className="mt-4 rounded border-2 border-frame bg-progress px-3 py-1 font-pixel text-[13px] text-page"
      >
        Got it
      </button>
    </section>
  );
}
