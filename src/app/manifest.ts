import type { MetadataRoute } from "next";
import { APP_NAME } from "@/lib/brand";

/** Permite instalar o aplicativo na tela inicial do celular. */
export default function manifest(): MetadataRoute.Manifest {
  return { name: APP_NAME, short_name: APP_NAME, description: "Ofertas de serviço de transporte da MLOG", lang: "pt-BR", start_url: "/conta/ofertas", display: "standalone", background_color: "#24282c", theme_color: "#24282c",
    icons: [{ src: "/app-192.png", sizes: "192x192", type: "image/png" }, { src: "/app-512.png", sizes: "512x512", type: "image/png" }] };
}
