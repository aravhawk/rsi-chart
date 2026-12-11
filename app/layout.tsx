import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteUrl = "https://rsi.aravhawk.com";
const title = "Field — US stocks and ETFs";
const description =
  "Candlestick charts for US stocks and ETFs, with the Wilder RSI number, regular divergences, and pre-market and after-hours. No sign-in.";

const themeScript = `(() => { try { var stored = localStorage.getItem("theme"); var theme = stored === "light" || stored === "dark" ? stored : (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"); var root = document.documentElement; root.dataset.theme = theme; root.style.colorScheme = theme; root.classList.toggle("dark", theme === "dark"); var color = theme === "dark" ? "#000000" : "#ffffff"; var metas = document.querySelectorAll('meta[name="theme-color"]'); if (!metas.length) { var meta = document.createElement("meta"); meta.name = "theme-color"; meta.content = color; document.head.appendChild(meta); } else { for (var i = 0; i < metas.length; i++) { metas[i].setAttribute("content", color); metas[i].removeAttribute("media"); } } } catch (e) {} })();`;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title,
  description,
  applicationName: "Field",
  alternates: { canonical: siteUrl },
  openGraph: {
    title,
    description,
    siteName: "Field",
    url: siteUrl,
    type: "website",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
  icons: {
    icon: [{ url: "/icon", type: "image/png", sizes: "32x32" }],
    apple: [{ url: "/apple-icon", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
