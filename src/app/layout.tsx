import type { Metadata } from "next";
import { Anton, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
/** Condensed display face, only for big numbers (scores, "30s"). */
const anton = Anton({ variable: "--font-anton", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: {
    default: "Vibeproof: is your vibe-coded app leaking secrets?",
    template: "%s · Vibeproof",
  },
  description:
    "Paste your app's URL and find leaked API keys, exposed databases and missing security headers in 30 seconds. Copy-paste fixes for Cursor, Lovable and Bolt.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`dark ${geistSans.variable} ${geistMono.variable} ${anton.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
