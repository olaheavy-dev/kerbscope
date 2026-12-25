import type { Metadata } from "next";
import { JetBrains_Mono, Onest } from "next/font/google";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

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

export const metadata: Metadata = {
  title: "Kerbscope: check a used car before you buy it",
  description:
    "Enter a UK number plate. Kerbscope reads the MOT history and mileage, shows each fault on the car, and tells you what to ask the seller.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The script sets data-theme before React starts, so the server's html differs on purpose.
    <html
      lang="en"
      className={`${onest.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="bg-bg-primary text-text-primary antialiased">{children}</body>
    </html>
  );
}
