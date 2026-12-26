import { JetBrains_Mono, Onest } from "next/font/google";

const onest = Onest({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-onest",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
  variable: "--font-jetbrains-mono",
});

/** For the html element. The last error page brings its own, so it needs these too. */
export const FONT_CLASS = `${onest.variable} ${jetbrainsMono.variable}`;
