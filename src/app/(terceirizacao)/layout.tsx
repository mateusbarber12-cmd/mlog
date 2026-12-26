import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { SiteHeader } from "@/components/site-header";
import { WhatsappFloat } from "@/components/whatsapp";

export const metadata: Metadata = { alternates: { canonical: "./" } };

export default function OutsourcingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="site">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-30 focus:bg-white focus:p-3">Ir para o conteúdo</a>
      <SiteHeader variant="outsourcing" />
      <main id="conteudo">{children}</main>
      <footer className="border-t border-[#eeeeee] py-10 pb-24">
        <div className="wrap flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div><Logo className="h-12" /><p className="mt-3 text-sm text-muted">Terceirização de serviços na Bahia</p></div>
          <nav aria-label="Rodapé" className="flex flex-wrap gap-x-7 text-[0.95rem]">
            {[["/", "Diárias e viagens"], ["/contato?perfil=vaga", "Quero trabalhar"], ["/contato?perfil=empresa", "Contato"], ["/privacidade", "Privacidade"]].map(([h, l]) => (
              <Link key={h} href={h} className="flex min-h-11 items-center text-muted hover:text-ink">{l}</Link>
            ))}
          </nav>
        </div>
      </footer>
      <WhatsappFloat text="Olá! Vim pelo site da Mlog e quero falar sobre terceirização." />
    </div>
  );
}
