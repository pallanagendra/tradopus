import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tradopus",
    short_name: "Tradopus",
    description: "See your edge. Master your trades.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#070d1f",
    theme_color: "#1f6bff",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
