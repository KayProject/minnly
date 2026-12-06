import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";
import { TOP_SCRIPT } from "@/ui/app/ThemeToggle";
import "./globals.css";

// Downloaded at build time and served from our own domain.
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "500", "600", "800"], variable: "--font-poppins", display: "swap" });

const site = process.env.PUBLIC_ORIGIN ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "Minnly: gifts they choose", template: "%s · Minnly" },
  description: "Set a gifting budget once. Minnly sends each gift on the day, and the person receiving it chooses what it becomes: their own currency, gold, dollars or crypto.",
  openGraph: { type: "website", siteName: "Minnly" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#121212" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${poppins.variable}`} suppressHydrationWarning>
      <head>
        {/* Applies the saved top card look before the first paint. */}
        <script dangerouslySetInnerHTML={{ __html: TOP_SCRIPT }} />
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
