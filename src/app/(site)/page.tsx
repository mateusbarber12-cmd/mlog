import { ArrowRight, Banknote, CalendarCheck, ClipboardList, Handshake, PackageCheck, Smartphone, Wallet } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import equipe from "@/assets/equipe.jpg";
import motorista from "@/assets/motorista-recorte.png";
import portal from "@/assets/portal-empresa.png";
import { Checks, Closing, Faq, HeroPhoto, OfferCard, Steps } from "@/components/site-blocks";
import { APP_NAME } from "@/lib/brand";
import { siteServices } from "@/lib/site-services";

/** Ajuda o Google a mostrar o nome da empresa, e não só o endereço. */
const url = "https://mlogsolucoes.com.br";
const about = JSON.stringify([
  { "@context": "https://schema.org", "@type": "WebSite", name: "MLOG Soluções", alternateName: ["MLOG", "MLOG Soluções que Conectam"], url: `${url}/` },
  { "@context": "https://schema.org", "@type": "Organization", name: "MLOG Soluções que Conectam", url, logo: `${url}/app-512.png`, areaServed: { "@type": "State", name: "Bahia" } },
]);

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: about }} />
      <section className="panel-top panel bg-peach">
        <div className="grid items-stretch gap-10 lg:grid-cols-[1.02fr_1fr] lg:gap-6">
          <div className="self-center px-5 sm:px-8 lg:py-16 lg:pl-[max(2rem,calc((100%-34rem)))] lg:pr-4">
            <h1>Gente certa para a sua <span className="hl">empresa</span>. Mais trabalho para o <span className="hl">profissional</span>.</h1>
            <p className="lead">A <strong className="font-semibold text-ink">MLOG</strong> conecta empresas a motoristas e ajudantes autônomos em toda a Bahia, por diária ou por viagem, com o veículo da empresa ou do motorista.</p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link href="/criar-conta?perfil=empresa" className="btn-main">Quero contratar</Link>
              <Link href="/criar-conta?perfil=profissional" className="btn-line">Quero trabalhar</Link>
            </div>
          </div>
          <HeroPhoto src={equipe} alt="Equipe de três profissionais com uniforme da Mlog em um galpão" position="object-[50%_30%]" />
        </div>
      </section>

      <section className="wrap band">
        <h2>Como <span className="hl">funciona</span></h2>
        <Steps items={[
          [ClipboardList, "A empresa publica", "Informa o local, as datas, a função e o valor."],
          [Smartphone, "O profissional vê", `A oferta chega ao ${APP_NAME}, no celular.`],
          [Handshake, "Os dois combinam", "O profissional se candidata e a empresa escolhe."],
          [PackageCheck, "O serviço é feito", "Tudo fica registrado, com comprovante."],
        ]} />
      </section>

      <section className="panel bg-[#eef4f9]">
        <div className="wrap band grid items-center gap-12 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
          <figure className="max-lg:order-2">
            <div className="rounded-3xl bg-[#0c2a46] p-2.5 shadow-[0_30px_60px_-24px_rgb(12_42_70/0.55)] md:p-3.5"><Image src={portal} alt="Tela inicial do painel da empresa, com saldo, serviços abertos e próximos dias" sizes="(min-width: 1024px) 640px, 100vw" className="h-auto w-full rounded-2xl" /></div>
            <figcaption className="mt-4 text-sm text-muted">Painel da empresa, com dados de exemplo</figcaption>
          </figure>
          <div>
            <h2>Contrate <span className="hl">motoristas e ajudantes</span> sem perder o controle</h2>
            <p className="lead">Sua empresa publica o serviço, compara os candidatos e acompanha tudo em um só lugar.</p>
            <Checks items={["Profissionais com documentos analisados", "Taxa mostrada antes de contratar", "Extrato e comprovante de cada serviço"]} />
            <Link href="/para-empresas" className="btn-main mt-9">Ver para empresas</Link>
          </div>
        </div>
      </section>

      <section className="wrap band grid items-center gap-14 lg:grid-cols-[1fr_1.05fr] lg:gap-10">
        <div>
          <h2>Você escolhe o <span className="hl">serviço</span>, o <span className="hl">dia</span> e o <span className="hl">lugar</span></h2>
          <p className="lead">No {APP_NAME}, motoristas e ajudantes com MEI ou CNPJ veem as ofertas da região antes de decidir.</p>
          <ul className="mt-9 grid gap-4 sm:grid-cols-3">
            {([[Banknote, "Valor à vista antes de aceitar", "bg-[#d9f0ea] text-[#0b6455]"], [CalendarCheck, "Dias que cabem na sua rotina", "bg-[#ffe6d3] text-[#a84300]"], [Wallet, "Ganhos sempre no celular", "bg-[#dfeaf5] text-[#17466f]"]] as const).map(([Icon, text, tone]) => (
              <li key={text} className="flex items-center gap-4 rounded-2xl border border-[#e4e6e8] p-5 font-medium leading-snug sm:block"><span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone}`}><Icon className="size-5" /></span><span className="sm:mt-4 sm:block">{text}</span></li>
            ))}
          </ul>
          <Link href="/para-profissionais" className="btn-main mt-9">Quero trabalhar</Link>
        </div>
        <figure>
          <div className="relative mx-auto h-[440px] max-w-[34rem] sm:h-[540px]">
            <div aria-hidden className="absolute inset-x-0 bottom-0 top-20 rounded-[3rem] rounded-br-[9rem] rounded-tl-[9rem] bg-brand sm:inset-x-8" />
            <Image src={motorista} alt="Motorista sorrindo, com a polo azul-marinho da Mlog e a chave do veículo na mão" sizes="460px" className="absolute bottom-0 left-1/2 h-full w-auto max-w-none -translate-x-1/2 object-contain object-bottom" />
            <OfferCard pay="R$ 250" total="Total R$ 1.250" dates="11/01 a 15/01, 5 dias" place="Salvador, às 7h" role="Motorista" className="absolute -left-1 bottom-36 max-sm:hidden" />
            <OfferCard pay="R$ 140" total="Total R$ 280" dates="18/01 a 19/01, 2 dias" place="Feira de Santana, às 7h" role="Ajudante" className="absolute -bottom-5 right-0" />
          </div>
          <figcaption className="mt-9 text-center text-sm text-muted">Ofertas de exemplo. Não são uma promessa de ganho.</figcaption>
        </figure>
      </section>

      <section className="wrap">
        <h2>O que você pode <span className="hl">contratar</span></h2>
        <ul className="mt-10 grid gap-5 sm:grid-cols-2">
          {siteServices.map((x) => (
            <li key={x.slug} className="group relative overflow-hidden rounded-3xl border border-[#e4e6e8]">
              <Image src={x.photo} alt="" sizes="(min-width: 640px) 600px, 100vw" className="h-56 w-full object-cover object-[50%_25%]" />
              <div className="p-6"><h3 className="text-xl!"><Link href={`/servicos/${x.slug}`} className="flex items-center justify-between gap-4 after:absolute after:inset-0 group-hover:text-brand-dark">{x.name}<ArrowRight aria-hidden className="size-5 shrink-0 text-brand-dark" /></Link></h3><p className="mt-2 leading-relaxed text-muted">{x.lead}</p></div>
            </li>
          ))}
        </ul>
      </section>

      <section className="wrap pt-16 md:pt-24">
        <div className="flex flex-col items-start justify-between gap-7 rounded-3xl border border-[#e6e6e6] p-8 md:flex-row md:items-center md:p-14">
          <div><h2>Precisa de uma equipe fixa?</h2><p className="lead mt-3!">Depósito, empilhadeira, conferência, controle de acesso e serviços gerais: peça uma cotação de terceirização.</p></div>
          <Link href="/terceirizacao" className="btn-line shrink-0">Ver terceirização</Link>
        </div>
      </section>

      <Faq title="Dúvidas comuns" items={[
        ["A plataforma já está funcionando?", "Estamos preparando a abertura. Você já pode criar sua conta e enviar o cadastro para análise."],
        ["Onde a MLOG atende?", "Em toda a Bahia, na capital e no interior. A oferta de profissionais depende dos cadastros em cada cidade."],
        ["Quem define o valor do serviço?", "A empresa informa o valor ao publicar, respeitando o mínimo definido pela MLOG. O profissional vê esse valor antes de aceitar."],
        ["Como a MLOG é remunerada?", "Por uma taxa administrativa paga pela empresa, mostrada separada do valor do profissional."],
      ]} />
      <Closing title="Comece pelo seu cadastro" href="/criar-conta" button="Criar conta" />
    </>
  );
}
