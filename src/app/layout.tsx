import type { Metadata, Viewport } from "next";
import { APP_NAME } from "@/lib/brand";
import { Barlow, Barlow_Semi_Condensed, Poppins } from "next/font/google";
import { Splash } from "@/components/splash";
import "./globals.css";

const barlow = Barlow({ variable: "--font-barlow", subsets: ["latin"], weight: ["400", "500", "600"] });
const semi = Barlow_Semi_Condensed({ variable: "--font-barlow-semi", subsets: ["latin"], weight: ["600", "700"] });
const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin"], weight: ["400", "500", "600"] });

/** Fundo azul que o iPhone mostra enquanto o aplicativo carrega, um arquivo por tamanho de tela: largura, altura e densidade. */
const startupImage = [[440, 956, 3], [430, 932, 3], [420, 912, 3], [402, 874, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3], [375, 812, 3], [414, 896, 3], [414, 896, 2], [375, 667, 2]].map(([w, h, r]) => ({ url: `/abertura/${w * r}x${h * r}.png`, media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)` }));

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: "MLOG | Motoristas e ajudantes na Bahia", template: "%s | MLOG" },
  description: "Contrate motoristas e ajudantes com MEI ou CNPJ em toda a Bahia, por diária ou por viagem.",
  verification: { google: "BHrPX4d0U1XNpIMMY78VwacathWnBsQFcOnmO8ZwDEI" },
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "black-translucent", startupImage },
  openGraph: { siteName: "MLOG – Soluções que Conectam", locale: "pt_BR", type: "website" },
};

/** O conteúdo ocupa a tela toda. A faixa atrás do relógio e a área de baixo são tratadas no CSS. */
export const viewport: Viewport = { viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning className={`${barlow.variable} ${semi.variable} ${poppins.variable}`}>
      <body><Splash />{children}</body>
    </html>
  );
}
