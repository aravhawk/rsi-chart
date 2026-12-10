import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import "./globals.css";

const plexSans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

const themeScript = `(() => { try { var stored = localStorage.getItem("theme"); var theme = stored === "light" || stored === "dark" ? stored : (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"); var root = document.documentElement; root.dataset.theme = theme; root.style.colorScheme = theme; root.classList.toggle("dark", theme === "dark"); } catch (e) {} })();`;

export const metadata: Metadata = {
  title: "Field — US stocks and ETFs",
  description: "Candlestick charts with Wilder RSI and regular RSI divergences for US-listed stocks and ETFs.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${plexSans.variable} ${plexMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
