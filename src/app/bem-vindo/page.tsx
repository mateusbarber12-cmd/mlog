import type { Metadata, Viewport } from "next";
import { Welcome } from "./welcome";

export const metadata: Metadata = { title: "Conheça o MotoristaLog", robots: { index: false } };
export const viewport: Viewport = { themeColor: "#0c2a46", viewportFit: "cover" };
export default function Page() { return <Welcome />; }
