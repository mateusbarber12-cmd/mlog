import type { Metadata, Viewport } from "next";
import { Install } from "./install";

const title = "Instale o Mlog Conecta no seu celular", description = "Cargas e diárias na Bahia. Veja o passo a passo para iPhone e Android.";
export const metadata: Metadata = { title, description, alternates: { canonical: "/instalar" }, openGraph: { title, description, url: "/instalar", images: [{ url: "/app-512.png", width: 512, height: 512, alt: "Ícone do Mlog Conecta" }] } };
export const viewport: Viewport = { themeColor: "#0c2a46" };
export default function Page() { return <Install />; }
