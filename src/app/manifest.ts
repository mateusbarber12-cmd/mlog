import type { MetadataRoute } from "next";
import { APP_NAME } from "@/lib/brand";

/** Permite instalar o aplicativo na tela inicial do celular. */
export default function manifest(): MetadataRoute.Manifest {
  return { name: APP_NAME, short_name: APP_NAME, description: "Diárias e viagens para motoristas e ajudantes", lang: "pt-BR", id: "/conta", start_url: "/conta/inicio", scope: "/", display: "standalone", background_color: "#0c2a46", theme_color: "#0c2a46",
    icons: [{ src: "/app-192.png", sizes: "192x192", type: "image/png" }, { src: "/app-512.png", sizes: "512x512", type: "image/png" }] };
}
