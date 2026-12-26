import { ClipboardList, Eye, FileText, HeartHandshake, MessagesSquare, ShieldCheck, Target, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import equipe from "@/assets/equipe.jpg";
import { Checks, Faq, Steps } from "@/components/site-blocks";
import { WhatsappLink } from "@/components/whatsapp";
import { whatsappLabel } from "@/lib/brand";
import { outsourcingServices, scheduleOptions, serviceOptions, startOptions } from "@/lib/outsourcing";
import { QuoteForm } from "./quote-form";

const title = "Terceirização de serviços na Bahia", description = "Auxiliar de depósito, operador de empilhadeira, conferente, controlador de acesso, serviços gerais e motorista para empresas da Bahia. Peça uma cotação.";
export const metadata: Metadata = { title, description, openGraph: { title: `${title} | MLOG`, description, url: "/terceirizacao", locale: "pt_BR", type: "website" } };

const values = [
  [HeartHandshake, "Respeito às pessoas", "Tratamos bem quem trabalha com a gente e quem nos contrata."],
  [Eye, "Transparência", "Escopo, valor e responsabilidades por escrito, antes de começar."],
  [ShieldCheck, "Segurança", "Cada função com a orientação e o equipamento de proteção que ela exige."],
  [Target, "Compromisso", "O que foi combinado no contrato é o que orienta o trabalho."],
] as const;

export default function Page() {
  return (
    <>
      <section className="wrap grid items-center gap-10 py-10 md:py-14 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
        <div>
          <h1>Terceirize a <span className="text-[#c24e00]">equipe</span>.<br />Foque no seu <span className="text-[#c24e00]">negócio</span>.</h1>
          <p className="lead">A <strong className="font-semibold text-ink">Mlog</strong> monta e coordena equipes de depósito, controle de acesso, serviços gerais e transporte para empresas da Bahia.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a href="#cotacao" className="btn-main">Pedir cotação</a>
            <WhatsappLink text="Olá! Vim pelo site da Mlog e quero falar sobre terceirização.">Falar no WhatsApp</WhatsappLink>
          </div>
        </div>
        <Image src={equipe} alt="Equipe de três profissionais com uniforme da Mlog em um galpão" preload sizes="(min-width: 1024px) 520px, 100vw" className="h-[420px] w-full rounded-[2.5rem] object-cover object-[50%_35%] sm:h-[540px]" />
      </section>

      <section id="servicos" className="wrap band">
        <h2>Serviços oferecidos</h2>
        <ul className="mt-10 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {outsourcingServices.map((s) => (
            <li key={s.name}>
              <Image src={s.photo} alt={s.alt} sizes="(min-width: 1024px) 350px, (min-width: 640px) 50vw, 100vw" className="h-60 w-full rounded-3xl object-cover object-top" />
              <h3 className="mt-5 text-xl!">{s.name}</h3><div className="[&_ul]:mt-4"><Checks items={s.tasks} /></div>
              <WhatsappLink text={`Olá! Vim pelo site da Mlog e quero uma cotação de terceirização: ${s.name}.`} className="mt-4 inline-flex min-h-11 items-center font-medium underline underline-offset-4">Cotar<span className="sr-only"> {s.name}</span> no WhatsApp</WhatsappLink>
            </li>
          ))}
        </ul>
        <p className="mt-12 text-lg">Precisa de outra função? <a href="#cotacao" className="font-medium underline">Conte para a gente na cotação.</a></p>
      </section>

      <section className="bg-peach">
        <div id="como-funciona" className="wrap band [&_ol_span]:bg-white">
          <h2>Da cotação à equipe em campo</h2>
          <Steps items={[
            [ClipboardList, "Você pede a cotação", "Informe os serviços, a cidade e o tamanho da equipe."],
            [MessagesSquare, "Entendemos a operação", "Conversamos sobre rotina, horários e necessidades."],
            [FileText, "Você recebe a proposta", "Escopo, valor e responsabilidades por escrito."],
            [UsersRound, "A equipe começa", "Depois do contrato assinado, na data combinada."],
          ]} />
        </div>
      </section>

      <section id="valores" className="wrap band">
        <div className="grid gap-10 md:grid-cols-2">
          <div><h2>Nossa missão</h2><p className="lead">Conectar empresas a boas equipes e gerar trabalho digno na Bahia.</p></div>
          <div><h2>Nossa visão</h2><p className="lead">Ser a parceira de confiança das empresas baianas quando o assunto é gente.</p></div>
        </div>
        <h2 className="mt-16">Nossos valores</h2>
        <ul className="mt-8 grid gap-9 sm:grid-cols-2 lg:grid-cols-4">
          {values.map(([Icon, name, text]) => (
            <li key={name}><span aria-hidden className="grid size-14 place-items-center rounded-full bg-peach text-brand-dark"><Icon strokeWidth={1.6} /></span><h3 className="mt-5">{name}</h3><p className="mt-1.5 leading-relaxed text-muted">{text}</p></li>
          ))}
        </ul>
      </section>

      <section className="wrap">
        <h2>Terceirização ou diária?</h2>
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <div className="rounded-3xl border-2 border-brand p-7 md:p-10">
            <h3 className="text-2xl!">Terceirização</h3><Checks items={["Para necessidade contínua", "Contrato entre a sua empresa e a Mlog", "Equipe contratada e coordenada pela Mlog", "Valor definido em proposta"]} />
            <a href="#cotacao" className="btn-main mt-8">Pedir cotação</a>
          </div>
          <div className="rounded-3xl border border-[#e6e6e6] p-7 md:p-10">
            <h3 className="text-2xl!">Diária ou viagem</h3><Checks items={["Para demanda pontual", "Você publica o serviço na plataforma", "Profissional autônomo, com CNPJ ou MEI", "Você informa o valor do serviço"]} />
            <Link href="/para-empresas" className="btn-line mt-8">Conhecer a plataforma</Link>
          </div>
        </div>
      </section>

      <Faq title="Dúvidas sobre terceirização" items={[
        ["Quanto custa terceirizar?", "Depende da função, do número de pessoas, da escala, da cidade e dos materiais. Por isso o valor vem em uma proposta feita para a sua operação."],
        ["Quem contrata e paga a equipe?", "Na terceirização, a prestadora de serviços contrata, paga e coordena os trabalhadores. Sua empresa paga pelo serviço definido em contrato."],
        ["Quem dá as orientações do dia a dia?", "A coordenação da Mlog. Sua empresa combina o serviço e as prioridades com ela."],
        ["O controlador de acesso faz vigilância?", "Não. Ele recebe, identifica e registra pessoas, veículos e entregas. Vigilância patrimonial é outra atividade, feita só por empresa autorizada pela Polícia Federal."],
        ["Materiais e equipamentos estão incluídos?", "Isso é combinado na proposta. O contrato diz o que cada parte fornece."],
        ["Quais cidades são atendidas?", "Recebemos pedidos de toda a Bahia. A disponibilidade em cada cidade é confirmada na proposta."],
      ]} />

      <section id="cotacao" className="bg-[#f7f7f7]">
        <div className="wrap band grid gap-10 lg:grid-cols-[1fr_1.5fr]">
          <div><h2>Peça sua cotação</h2><p className="lead">Preencha os dados e a equipe da Mlog entra em contato. O pedido não gera compromisso.</p>
            <p className="mt-8 font-medium">Prefere conversar?</p>
            <WhatsappLink text="Olá! Vim pelo site da Mlog e quero uma cotação de terceirização." className="btn-line mt-3 bg-white">{whatsappLabel}</WhatsappLink></div>
          <QuoteForm services={serviceOptions} schedules={scheduleOptions} starts={startOptions} />
        </div>
      </section>
    </>
  );
}
