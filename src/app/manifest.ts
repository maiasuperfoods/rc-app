import type { MetadataRoute } from "next";

/**
 * Makes the app installable: added to a phone's home screen it opens full screen, with its own icon
 * and no browser bars. Colours match the light theme, which is the default.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Renaissance Commerce",
    short_name: "Renaissance",
    description: "Your brand's numbers, creative and coaching in one place.",
    start_url: "/?source=app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f3ec",
    theme_color: "#f6f3ec",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Today", url: "/" },
      { name: "Daily spend", url: "/spend" },
      { name: "Weekly brief", url: "/wbr" },
      { name: "Coaching", url: "/coaching" },
    ],
  };
}
