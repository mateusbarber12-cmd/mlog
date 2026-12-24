import type { Metadata } from "next";
import Link from "next/link";
import { Faq, Steps, TruckScene } from "@/components/site-blocks";

export const metadata: Metadata = { title: "Para empresas", description: "Publique serviços e encontre motoristas e ajudantes em Salvador e Região Metropolitana." };

export default function Page() {
  return (
    <>
      <section className="relative overflow-hidden bg-brand"><div className="wrap pt-12 lg:min-h-[30rem] lg:py-24"><div className="lg:w-1/2">
        <h1 className="max-w-3xl text-4xl md:text-5xl">Seu caminhão não para por falta de motorista</h1>
        <p className="mt-5 max-w-2xl text-lg">Publique o serviço, por diária ou por viagem, e escolha entre os motoristas e ajudantes interessados.</p>
        <Link href="/criar-conta?perfil=empresa" className="btn-dark mt-8">Quero contratar</Link>
        </div>
        <div className="-mx-4 mt-8 sm:-mx-6 lg:absolute lg:inset-y-0 lg:right-0 lg:mx-0 lg:mt-0 lg:w-[46%]"><TruckScene /></div>
      </div></section>
      <section className="wrap py-16 md:py-20">
        <h2 className="text-3xl md:text-4xl">Como sua empresa contrata</h2>
        <Steps items={[
          ["Cadastro", "Envie os dados da empresa. A MLOG analisa antes de liberar o acesso."],
          ["Publicação", "Descreva o serviço, o local, as datas, o veículo e o valor."],
          ["Escolha", "Compare os motoristas interessados e selecione um."],
          ["Conclusão", "Confira o comprovante, confirme o serviço e avalie o profissional."],
        ]} />
      </section>
      <section className="bg-soft"><div className="wrap grid gap-10 py-16 md:grid-cols-2 md:py-20">
        <div>
          <h2 className="text-3xl md:text-4xl">Você sabe quanto paga e para quem</h2>
          <p className="mt-4 text-lg">A taxa da MLOG é somada ao valor do serviço e aparece separada. O percentual depende do contrato da sua empresa.</p>
        </div>
        <dl className="bg-white p-6 text-lg">
          <div className="flex justify-between gap-4 py-3"><dt>Valor do motorista</dt><dd className="tabular-nums">R$ 500,00</dd></div>
          <div className="flex justify-between gap-4 py-3"><dt>Taxa MLOG</dt><dd className="tabular-nums">R$ 50,00</dd></div>
          <div className="flex justify-between gap-4 border-t-2 border-ink py-3 text-2xl font-semibold"><dt>Total</dt><dd className="tabular-nums">R$ 550,00</dd></div>
          <p className="mt-2 text-base text-muted">Exemplo ilustrativo, com taxa de 10%.</p>
        </dl>
      </div></section>
      <section className="wrap py-16 md:py-20">
        <h2 className="text-3xl md:text-4xl">Dúvidas de empresas</h2>
        <Faq items={[
          ["Que tipo de serviço posso pedir?", "Motorista por diária ou por viagem para dirigir o veículo da sua empresa, ajudante por diária e frete com veículo do motorista. As modalidades disponíveis são confirmadas no cadastro."],
          ["Outras empresas veem meus serviços e valores?", "Não. Cada empresa acessa só os próprios serviços. As ofertas abertas aparecem apenas para motoristas compatíveis."],
          ["Como os motoristas são avaliados?", "A MLOG confere os documentos no cadastro. Depois de cada serviço, a empresa pode avaliar o motorista."],
        ]} />
      </section>
    </>
  );
}
