import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "@fontsource/inter/300.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "./globals.css";
import { Suspense } from "react";
import { SmoothScroll } from "@/components/smooth-scroll";

import { SITE_URL } from "@/lib/content";

const LANDING = SITE_URL;

export const metadata: Metadata = {
  metadataBase: new URL(LANDING),
  title: "Secure 97 — Live Casino & Sports Betting | Join for Bonus",
  description:
    "Play live roulette, teen patti, blackjack and bet on cricket and football at Secure 97. Join our Telegram for a joining bonus and the latest updates.",
  keywords: [
    "Secure 97",
    "online casino",
    "live casino",
    "live roulette",
    "teen patti online",
    "sports betting",
    "cricket betting",
    "casino joining bonus",
    "online casino UAE",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: LANDING,
    siteName: "Secure 97",
    title: "Secure 97 — Live Casino & Sports Betting",
    description: "Live tables, sports and a joining bonus for our Telegram community.",
    images: [{ url: "/brand/secure97-logo.webp", width: 2170, height: 708, alt: "Secure 97" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Secure 97 — Live Casino & Sports Betting",
    description: "Live tables, sports and a joining bonus for our Telegram community.",
    images: ["/brand/secure97-logo.webp"],
  },
  robots: { index: true, follow: true },
  icons: { icon: "/icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#0a081c",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      {/* Browser extensions can add attributes to body before React hydrates. */}
      <body suppressHydrationWarning>
        <Script id="gtm" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','GTM-579TBVLC');`}
        </Script>
        <Suspense>
          <SmoothScroll />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
