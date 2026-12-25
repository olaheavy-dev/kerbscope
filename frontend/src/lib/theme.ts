export type Theme = "dark" | "light";

export const THEME_KEY = "kerbscope-theme";

/**
 * Runs in the page's head, before the first paint, so nobody sees the wrong colours first. The
 * person's own choice wins. Without one, the site follows the device. Next.js, "Preventing flash
 * before hydration": https://nextjs.org/docs/app/guides/preventing-flash-before-hydration
 */
export const THEME_SCRIPT = `(function(){var t;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";document.documentElement.dataset.theme=t})()`;

// Set only when the browser would not store the choice. It then lasts until the page closes, and
// wins over an older choice that is still in storage.
let choiceOnThisPage: Theme | null = null;

/** The theme that the person chose, or null when the site follows the device. */
export function chosenTheme(): Theme | null {
  if (choiceOnThisPage) return choiceOnThisPage;
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    return stored === "light" || stored === "dark" ? stored : null;
  } catch {
    // Some private browsing modes refuse storage.
    return null;
  }
}

export function rememberTheme(theme: Theme) {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
    choiceOnThisPage = null;
  } catch {
    choiceOnThisPage = theme;
  }
}

export function showTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}

export const LIGHT_DEVICE = "(prefers-color-scheme: light)";

/** The person's choice, or the device's colours without one. */
export function themeToShow(): Theme {
  return chosenTheme() ?? (window.matchMedia(LIGHT_DEVICE).matches ? "light" : "dark");
}
