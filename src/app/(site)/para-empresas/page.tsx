import { ClipboardList, PackageCheck, UserCheck, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import equipeGalpao from "@/assets/equipe-galpao.jpg";
import portal from "@/assets/portal-empresa.png";
import { Checks, Closing, Faq, HeroPhoto, Steps } from "@/components/site-blocks";

export const metadata: Metadata = { title: "Contratar motorista e ajudante na Bahia", description: "Publique o serviço e escolha motoristas e ajudantes com MEI ou CNPJ em toda a Bahia." };

export default function Page() {
  return (
    <>
      <section className="panel-top panel bg-[#eef4f9]">
        <div className="grid items-stretch gap-10 lg:grid-cols-[1.02fr_1fr] lg:gap-6">
          <div className="self-center px-5 sm:px-8 lg:py-16 lg:pl-[max(2rem,calc((100%-34rem)))] lg:pr-4">
            <h1>Sua operação não para por <span className="hl">falta de gente</span></h1>
            <p className="lead">Publique o serviço e escolha entre motoristas e ajudantes interessados, todos com MEI ou CNPJ.</p>
            <Link href="/criar-conta?perfil=empresa" className="btn-main mt-9">Quero contratar</Link>
          </div>
          <HeroPhoto src={equipeGalpao} alt="Três profissionais com a polo da Mlog em um galpão" position="object-[45%_30%]" />
        </div>
      </section>
      <section className="wrap band">
        <h2>Como sua empresa <span className="hl">contrata</span></h2>
        <Steps items={[
          [UserPlus, "Cadastro", "Envie os dados da empresa para análise."],
          [ClipboardList, "Publicação", "Descreva o local, as datas, a função e o valor."],
          [UserCheck, "Escolha", "Compare os interessados e selecione um."],
          [PackageCheck, "Conclusão", "Confira o comprovante, confirme e avalie."],
        ]} />
      </section>
      <section className="panel bg-peach">
        <div className="wrap band grid items-center gap-12 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
          <div>
            <h2>Tudo no <span className="hl">seu painel</span></h2>
            <p className="lead">Da publicação ao comprovante, cada serviço tem o próprio registro.</p>
            <Checks items={["Candidatos com nota e número de diárias feitas", "Etapas do serviço atualizadas pelo profissional", "Extrato com filtro, Excel e PDF", "Avisos por e-mail do que precisa da sua atenção"]} />
          </div>
          <figure>
            <div className="rounded-3xl bg-[#0c2a46] p-2.5 shadow-[0_30px_60px_-24px_rgb(12_42_70/0.55)] md:p-3.5"><Image src={portal} alt="Tela inicial do painel da empresa, com saldo, serviços abertos e próximos dias" sizes="(min-width: 1024px) 640px, 100vw" className="h-auto w-full rounded-2xl" /></div>
            <figcaption className="mt-4 text-sm text-muted">Painel da empresa, com dados de exemplo</figcaption>
          </figure>
        </div>
      </section>
      <section className="wrap grid items-center gap-10 pt-16 md:grid-cols-2 md:pt-24">
        <div>
          <h2>Você sabe quanto paga e para quem</h2>
          <p className="lead">A taxa da MLOG é somada ao valor do serviço e aparece separada. O percentual depende do tipo de serviço e do volume do mês, e você vê tudo antes de publicar.</p>
        </div>
        <div className="rounded-3xl border border-[#e6e6e6] p-7 md:p-9">
          <dl>
            <div className="flex justify-between gap-4 py-3"><dt className="text-muted">Valor do profissional</dt><dd className="tabular-nums">R$ 500,00</dd></div>
            <div className="flex justify-between gap-4 py-3"><dt className="text-muted">Taxa MLOG</dt><dd className="tabular-nums">R$ 50,00</dd></div>
            <div className="mt-2 flex justify-between gap-4 border-t border-[#e6e6e6] pt-5 text-2xl font-semibold"><dt>Total</dt><dd className="tabular-nums">R$ 550,00</dd></div>
          </dl>
          <p className="mt-4 text-sm text-muted">Exemplo ilustrativo de carga com veículo e motorista, com taxa de 10%.</p>
        </div>
      </section>
      <Faq title="Dúvidas de empresas" items={[
        ["Que tipo de serviço posso pedir?", "Motorista por diária ou por viagem para dirigir o veículo da sua empresa, ajudante por diária, e veículo com motorista para as suas cargas. As modalidades disponíveis são confirmadas no cadastro."],
        ["E se eu precisar de outra função ou de equipe fixa?", "Depósito, empilhadeira, conferência, controle de acesso e serviços gerais são atendidos pela terceirização da Mlog. Peça uma cotação na página Terceirização."],
        ["Outras empresas veem meus serviços e valores?", "Não. Cada empresa acessa só os próprios serviços. As ofertas abertas aparecem apenas para profissionais compatíveis."],
        ["Como os profissionais são avaliados?", "A MLOG confere os documentos no cadastro. Depois de cada serviço, a empresa pode avaliar o profissional."],
      ]} />
      <Closing title="Encontre quem vai fazer o seu próximo serviço" href="/criar-conta?perfil=empresa" button="Quero contratar" />
    </>
  );
}
