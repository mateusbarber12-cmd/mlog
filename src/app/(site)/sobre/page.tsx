import type { Metadata } from "next";
import { Purpose } from "@/components/purpose";
import { Closing } from "@/components/site-blocks";

export const metadata: Metadata = { title: "Sobre nós", description: "Conheça a MLOG, empresa de intermediação de serviços para transporte, logística e apoio em toda a Bahia." };

export default function Page() {
  return (
    <>
      <section className="wrap pt-14 md:pt-20">
        <h1 className="max-w-4xl">Entre quem precisa e quem faz</h1>
        <p className="lead max-w-2xl!">Somos uma empresa de intermediação de serviços para transporte, logística e apoio. Ligamos empresas a motoristas, ajudantes e auxiliares e cuidamos do registro de cada etapa.</p>
      </section>
      <section className="wrap band grid gap-10 md:grid-cols-3">
        {[
          ["O que fazemos", "Analisamos cadastros, organizamos as ofertas, acompanhamos os serviços e mantemos o histórico financeiro."],
          ["Como ganhamos", "Com uma taxa administrativa paga pela empresa. Ela aparece separada do valor do profissional."],
          ["Onde atendemos", "Em toda a Bahia, da capital ao interior. Você escolhe as cidades em que quer contratar ou trabalhar."],
        ].map(([t, x]) => <div key={t} className="border-t-2 border-brand pt-5"><h2 className="text-xl!">{t}</h2><p className="mt-3 leading-relaxed text-muted">{x}</p></div>)}
      </section>
      <Purpose />
      <Closing title="Quer conversar com a equipe?" href="/contato" button="Falar com a MLOG" />
    </>
  );
}
