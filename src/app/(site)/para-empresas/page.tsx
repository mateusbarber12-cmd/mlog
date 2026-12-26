import { ClipboardList, PackageCheck, UserCheck, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Closing, Faq, Steps, Truck } from "@/components/site-blocks";

export const metadata: Metadata = { title: "Contratar motorista e ajudante em Salvador", description: "Publique o serviço, por diária ou por viagem, e escolha motoristas e ajudantes em Salvador e Região Metropolitana." };

export default function Page() {
  return (
    <>
      <section className="wrap grid items-center gap-10 py-12 md:py-16 lg:grid-cols-2">
        <div>
          <h1>Seu caminhão não para por falta de motorista</h1>
          <p className="lead">Publique o serviço e escolha entre os motoristas e ajudantes interessados.</p>
          <Link href="/criar-conta?perfil=empresa" className="btn-main mt-8">Quero contratar</Link>
        </div>
        <div className="rounded-[2.5rem] bg-peach px-5 py-16 sm:px-10 lg:py-24"><Truck className="w-full" /></div>
      </section>
      <section className="wrap band">
        <h2>Como sua empresa contrata</h2>
        <Steps items={[
          [UserPlus, "Cadastro", "Envie os dados da empresa para análise."],
          [ClipboardList, "Publicação", "Descreva o local, as datas, o veículo e o valor."],
          [UserCheck, "Escolha", "Compare os interessados e selecione um."],
          [PackageCheck, "Conclusão", "Confira o comprovante, confirme e avalie."],
        ]} />
      </section>
      <section className="wrap grid items-center gap-10 md:grid-cols-2">
        <div>
          <h2>Você sabe quanto paga e para quem</h2>
          <p className="lead">A taxa da MLOG é somada ao valor do serviço e aparece separada. O percentual depende do contrato da sua empresa.</p>
        </div>
        <div className="rounded-3xl border border-[#e6e6e6] p-7 md:p-9">
          <dl>
            <div className="flex justify-between gap-4 py-3"><dt className="text-muted">Valor do motorista</dt><dd className="tabular-nums">R$ 500,00</dd></div>
            <div className="flex justify-between gap-4 py-3"><dt className="text-muted">Taxa MLOG</dt><dd className="tabular-nums">R$ 50,00</dd></div>
            <div className="mt-2 flex justify-between gap-4 border-t border-[#e6e6e6] pt-5 text-2xl font-semibold"><dt>Total</dt><dd className="tabular-nums">R$ 550,00</dd></div>
          </dl>
          <p className="mt-4 text-sm text-muted">Exemplo ilustrativo, com taxa de 10%.</p>
        </div>
      </section>
      <Faq title="Dúvidas de empresas" items={[
        ["Que tipo de serviço posso pedir?", "Motorista por diária ou por viagem para dirigir o veículo da sua empresa, ajudante por diária e frete com veículo do motorista. As modalidades disponíveis são confirmadas no cadastro."],
        ["Outras empresas veem meus serviços e valores?", "Não. Cada empresa acessa só os próprios serviços. As ofertas abertas aparecem apenas para motoristas compatíveis."],
        ["Como os motoristas são avaliados?", "A MLOG confere os documentos no cadastro. Depois de cada serviço, a empresa pode avaliar o motorista."],
      ]} />
      <Closing title="Encontre quem vai fazer o seu próximo serviço" href="/criar-conta?perfil=empresa" button="Quero contratar" />
    </>
  );
}
