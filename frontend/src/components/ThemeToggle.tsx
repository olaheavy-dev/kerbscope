"use client";

import { useSyncExternalStore } from "react";

import { LIGHT_DEVICE, type Theme, rememberTheme, showTheme, themeToShow } from "@/lib/theme";

function subscribe(notify: () => void): () => void {
  const shown = new MutationObserver(notify);
  shown.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  // Follow a device that changes at sunset, and a choice made in another tab.
  const device = window.matchMedia(LIGHT_DEVICE);
  const follow = () => showTheme(themeToShow());
  device.addEventListener("change", follow);
  window.addEventListener("storage", follow);
  return () => {
    shown.disconnect();
    device.removeEventListener("change", follow);
    window.removeEventListener("storage", follow);
  };
}

const shownTheme = (): Theme =>
  document.documentElement.dataset.theme === "light" ? "light" : "dark";

/** Light or dark. Until the person presses it, the site follows the device (lib/theme.ts). */
export function ThemeToggle() {
  const theme = useSyncExternalStore<Theme>(subscribe, shownTheme, () => "dark");

  function toggleTheme() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    showTheme(next);
    rememberTheme(next);
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      className="border-border-primary bg-bg-secondary text-text-primary hover:border-border-secondary hover:bg-surface-hover inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors"
    >
      {theme === "dark" ? (
        <svg
          viewBox="0 0 24 24"
          className="h-[18px] w-[18px]"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 24 24"
          className="h-[18px] w-[18px]"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
        </svg>
      )}
    </button>
  );
}
