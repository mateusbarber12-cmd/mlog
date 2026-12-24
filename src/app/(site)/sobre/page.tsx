import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Sobre nós" };

export default function Page() {
  return (
    <>
      <section className="bg-ink text-white"><div className="wrap py-16 md:py-24">
        <h1 className="max-w-3xl text-4xl md:text-5xl">A MLOG fica entre quem precisa e quem faz</h1>
        <p className="mt-5 max-w-2xl text-lg">Somos uma empresa de intermediação de serviços de transporte. Ligamos empresas a motoristas e ajudantes e cuidamos do registro de cada etapa.</p>
      </div></section>
      <section className="wrap grid gap-10 py-16 md:grid-cols-3 md:py-20">
        <div><h2 className="text-2xl">O que fazemos</h2><p className="mt-3">Analisamos cadastros, organizamos as ofertas, acompanhamos os serviços e mantemos o histórico financeiro.</p></div>
        <div><h2 className="text-2xl">Como ganhamos</h2><p className="mt-3">Com uma taxa administrativa paga pela empresa. Ela aparece separada do valor do profissional.</p></div>
        <div><h2 className="text-2xl">Onde começamos</h2><p className="mt-3">Em Salvador e Região Metropolitana, com a intenção de crescer para o restante da Bahia.</p></div>
      </section>
      <section className="bg-soft"><div className="wrap flex flex-col items-start justify-between gap-6 py-14 md:flex-row md:items-center">
        <h2 className="text-3xl">Quer conversar com a equipe?</h2><Link href="/contato" className="btn-main">Falar com a MLOG</Link>
      </div></section>
    </>
  );
}
