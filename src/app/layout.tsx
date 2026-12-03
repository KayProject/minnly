import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { SiteFooter } from "@/ui/parts/SiteFooter";
import { CookieNotice } from "@/ui/parts/CookieNotice";
import "./globals.css";

const outfit = localFont({ src: "./fonts/outfit-latin-wght-normal.woff2", variable: "--font-outfit", weight: "100 900", display: "swap" });

const site = process.env.PUBLIC_ORIGIN ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "Minnly: gifts they choose", template: "%s · Minnly" },
  description: "Set a gifting budget once. Minnly sends each gift on the day, and the person receiving it chooses what it becomes: their own currency, gold, dollars or crypto.",
  openGraph: { type: "website", siteName: "Minnly", images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Minnly: a red gift panel reading 20 dollars, from Mum, happy birthday" }] },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f7f5f4" }, { media: "(prefers-color-scheme: dark)", color: "#121212" }],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={outfit.variable}>
      <body>
        {children}
        <SiteFooter />
        <CookieNotice />
      </body>
    </html>
  );
}
