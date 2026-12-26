import type { Metadata } from "next";
import { Barlow, Barlow_Semi_Condensed, Poppins } from "next/font/google";
import "./globals.css";

const barlow = Barlow({ variable: "--font-barlow", subsets: ["latin"], weight: ["400", "500", "600"] });
const semi = Barlow_Semi_Condensed({ variable: "--font-barlow-semi", subsets: ["latin"], weight: ["600", "700"] });
const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: "MLOG | Motoristas e ajudantes em Salvador e região", template: "%s | MLOG" },
  description: "Contrate motoristas e ajudantes por diária ou por viagem em Salvador e Região Metropolitana. Motoristas veem as ofertas pelo celular.",
  verification: { google: "BHrPX4d0U1XNpIMMY78VwacathWnBsQFcOnmO8ZwDEI" },
  openGraph: { siteName: "MLOG – Soluções que Conectam", locale: "pt_BR", type: "website" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${barlow.variable} ${semi.variable} ${poppins.variable}`}>
      <body>{children}</body>
    </html>
  );
}
