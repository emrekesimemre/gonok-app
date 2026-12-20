import { Splash } from "@/components/Loading";
import { WebAnalytics } from "@/components/WebAnalytics";
import { getLogo } from "@/lib/logo";
import type { Metadata, Viewport } from "next";
import {
  Barlow_Condensed,
  IBM_Plex_Sans,
  IBM_Plex_Mono,
} from "next/font/google";
import "./globals.css";
const heading = Barlow_Condensed({
  subsets: ["latin", "latin-ext"],
  weight: ["600", "700"],
  variable: "--heading",
});
const sans = IBM_Plex_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
  variable: "--sans",
});
const mono = IBM_Plex_Mono({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500"],
  variable: "--mono",
});
export const metadata: Metadata = {
  title: "Gönok",
  description: "Haftalık okçuluk puanları",
  appleWebApp: { capable: true },
  icons: { apple: "/icons/apple-touch-icon.png" },
};
export const viewport: Viewport = {
  themeColor: "#0E1D73",
  viewportFit: "cover",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="tr"
      className={`${heading.variable} ${sans.variable} ${mono.variable}`}
    >
      <body>
        <Splash logo={getLogo()} />
        {children}
        <WebAnalytics />
      </body>
    </html>
  );
}
