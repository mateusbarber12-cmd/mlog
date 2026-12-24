import Link from "next/link";
import { Logo } from "@/components/logo";
import { SiteHeader } from "@/components/site-header";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-30 focus:bg-white focus:p-3">Ir para o conteúdo</a>
      <SiteHeader />
      <main id="conteudo">{children}</main>
      <footer className="bg-ink py-12 text-white">
        <div className="wrap flex flex-col justify-between gap-8 md:flex-row">
          <div><Logo dark className="h-12" /><p className="mt-4">Salvador e Região Metropolitana, Bahia</p></div>
          <nav aria-label="Rodapé" className="grid gap-x-12 sm:grid-cols-2">
            {[["/para-empresas", "Para empresas"], ["/para-profissionais", "Para profissionais"], ["/sobre", "Sobre nós"], ["/contato", "Contato"], ["/privacidade", "Privacidade"], ["/login", "Entrar"]].map(([h, l]) => (
              <Link key={h} href={h} className="flex min-h-11 items-center hover:underline">{l}</Link>
            ))}
          </nav>
        </div>
      </footer>
    </>
  );
}
