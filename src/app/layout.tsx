import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { getTheme } from "@/lib/theme";
import { RegisterServiceWorker } from "@/components/install-app";

// Renaissance Commerce font system: Satoshi for body and interface, Canela Light Italic for display
// headlines (Canela is registered in globals.css). Self-hosted so the build never depends on a font CDN.
const satoshi = localFont({ src: "../fonts/Satoshi-Variable.woff2", variable: "--font-satoshi", display: "swap", weight: "300 900" });
// Playfair is kept only for the typed "Renaissance Commerce" lockup, so the logo stays exactly as it was.
const playfair = localFont({
  src: [
    { path: "../fonts/playfair.woff2", style: "normal", weight: "400 900" },
    { path: "../fonts/playfair-italic.woff2", style: "italic", weight: "400 900" },
  ],
  variable: "--font-playfair",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Renaissance Commerce",
  description: "Your brand's numbers and creative, in the course's own language.",
  applicationName: "Renaissance Commerce",
  // Lets the app open full screen from an iPhone home screen, with a short name under the icon.
  appleWebApp: { capable: true, title: "Renaissance", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

// viewport-fit=cover lets the page reach under the notch and home bar; the shell pads for both.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f3ec" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0d" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = await getTheme();
  return (
    <html lang="en" data-theme={theme} className={`${satoshi.variable} ${playfair.variable}`}>
      <body>
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
