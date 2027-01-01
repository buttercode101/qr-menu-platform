import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Serif, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import ToastHost from "@/components/ToastHost";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  display: "swap",
});

const instrument = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: "QRMenu — Free QR Code Menu & Online Ordering for Restaurants",
  description:
    "The free QR code menu & online ordering platform for restaurants. Unlimited items, 6 QR modes, allergen labels, 12 languages with RTL, and zero forced signup. Free forever.",
  metadataBase: new URL("https://qr-menu-platform-beta.vercel.app"),
  openGraph: {
    title: "QRMenu — Your menu, but ridiculously good.",
    description:
      "Free forever QR code menus with online ordering, allergens, and no forced signup.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#f3f1ea",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${bricolage.variable} ${instrument.variable} ${jetbrains.variable} h-full antialiased`}
    >
      <body className="grain min-h-full flex flex-col bg-paper text-ink">
        {children}
        <ToastHost />
      </body>
    </html>
  );
}
