import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Semeia — Leitura Bíblica em Comunidade",
    short_name: "Semeia",
    description:
      "Desafios privados de leitura bíblica com leitor integrado, ofensivas diárias e feed social.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f8f6f0",
    theme_color: "#4a6b4e",
    lang: "pt-BR",
    icons: [
      {
        src: "/icons/icon-192.svg",
        sizes: "192x192",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.svg",
        sizes: "512x512",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
