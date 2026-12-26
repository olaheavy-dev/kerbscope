import localFont from "next/font/local";

// Our own copies, so a build never depends on what Google sends that day (#308). Each file holds every weight.
// Both have the SIL Open Font License, which stands beside them in src/fonts.

const onest = localFont({
  src: "../fonts/onest.woff2",
  weight: "400 700",
  display: "swap",
  variable: "--font-onest",
});

const jetbrainsMono = localFont({
  src: "../fonts/jetbrains-mono.woff2",
  weight: "500 700",
  display: "swap",
  variable: "--font-jetbrains-mono",
});

/** For the html element. The last error page brings its own, so it needs these too. */
export const FONT_CLASS = `${onest.variable} ${jetbrainsMono.variable}`;
