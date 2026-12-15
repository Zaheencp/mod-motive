import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Mod-Motive POS",
  description:
    "Car Accessories Shop POS, Inventory, Expenses & P&L Register",
  manifest: "/manifest.json",
  applicationName: "Mod-Motive POS",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Mod-Motive",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#09090B",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} dark`}>
      <body className="min-h-screen bg-[#09090B] font-sans text-[#F4F4F5] antialiased selection:bg-[#DC2626] selection:text-white">
        {children}
      </body>
    </html>
  );
}
