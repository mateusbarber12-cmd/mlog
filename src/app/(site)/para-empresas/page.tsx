import { ClipboardList, PackageCheck, UserCheck, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import equipeGalpao from "@/assets/equipe-galpao.jpg";
import { Closing, Faq, Photo, Steps } from "@/components/site-blocks";

export const metadata: Metadata = { title: "Contratar motorista e ajudante na Bahia", description: "Publique o serviço e escolha motoristas e ajudantes com MEI ou CNPJ em toda a Bahia." };

export default function Page() {
  return (
    <>
      <section className="wrap grid items-center gap-10 py-12 md:py-16 lg:grid-cols-2">
        <div>
          <h1>Sua operação não para por falta de gente</h1>
          <p className="lead">Publique o serviço e escolha entre motoristas e ajudantes interessados, todos com MEI ou CNPJ.</p>
          <Link href="/criar-conta?perfil=empresa" className="btn-main mt-8">Quero contratar</Link>
        </div>
        <Photo src={equipeGalpao} alt="Três profissionais com a polo da Mlog em um galpão" />
      </section>
      <section className="wrap band">
        <h2>Como sua empresa contrata</h2>
        <Steps items={[
          [UserPlus, "Cadastro", "Envie os dados da empresa para análise."],
          [ClipboardList, "Publicação", "Descreva o local, as datas, a função e o valor."],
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
            <div className="flex justify-between gap-4 py-3"><dt className="text-muted">Valor do profissional</dt><dd className="tabular-nums">R$ 500,00</dd></div>
            <div className="flex justify-between gap-4 py-3"><dt className="text-muted">Taxa MLOG</dt><dd className="tabular-nums">R$ 50,00</dd></div>
            <div className="mt-2 flex justify-between gap-4 border-t border-[#e6e6e6] pt-5 text-2xl font-semibold"><dt>Total</dt><dd className="tabular-nums">R$ 550,00</dd></div>
          </dl>
          <p className="mt-4 text-sm text-muted">Exemplo ilustrativo, com taxa de 10%.</p>
        </div>
      </section>
      <Faq title="Dúvidas de empresas" items={[
        ["Que tipo de serviço posso pedir?", "Motorista por diária ou por viagem para dirigir o veículo da sua empresa, ajudante por diária, e frete com veículo do motorista. As modalidades disponíveis são confirmadas no cadastro."],
        ["E se eu precisar de outra função ou de equipe fixa?", "Depósito, empilhadeira, conferência, controle de acesso e serviços gerais são atendidos pela terceirização da Mlog. Peça uma cotação na página Terceirização."],
        ["Outras empresas veem meus serviços e valores?", "Não. Cada empresa acessa só os próprios serviços. As ofertas abertas aparecem apenas para profissionais compatíveis."],
        ["Como os profissionais são avaliados?", "A MLOG confere os documentos no cadastro. Depois de cada serviço, a empresa pode avaliar o profissional."],
      ]} />
      <Closing title="Encontre quem vai fazer o seu próximo serviço" href="/criar-conta?perfil=empresa" button="Quero contratar" />
    </>
  );
}
