import { ArrowRight, ClipboardList, Handshake, PackageCheck, Smartphone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import profissional from "@/assets/profissional.jpg";
import { Checks, Closing, Faq, Steps } from "@/components/site-blocks";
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
      <section className="wrap grid items-center gap-10 py-10 md:py-14 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
        <div>
          <h1>Gente certa para a sua <span className="text-[#c24e00]">empresa</span>.<br />Mais trabalho para o <span className="text-[#c24e00]">profissional</span>.</h1>
          <p className="lead">A <strong className="font-semibold text-ink">MLOG</strong> conecta empresas a motoristas, ajudantes, auxiliares de logística e de serviços gerais em toda a Bahia.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/criar-conta?perfil=empresa" className="btn-main">Quero contratar</Link>
            <Link href="/criar-conta?perfil=profissional" className="btn-line">Quero trabalhar</Link>
          </div>
        </div>
        <div className="relative max-sm:mb-10">
          <Image src={profissional} alt="Profissional de barba, com capacete e polo azul-marinho da MLOG" preload sizes="(min-width: 1024px) 520px, 100vw" className="h-[420px] w-full rounded-[2.5rem] object-cover object-[50%_20%] sm:h-[540px]" />
          <div aria-label="Exemplo de oferta" role="group" className="absolute -bottom-10 left-5 rounded-2xl bg-white p-4 text-sm shadow-[0_16px_36px_-14px_rgb(36_40_44/0.45)] sm:-left-8 sm:bottom-10 sm:p-5">
            <p className="text-muted">Exemplo de oferta</p><p className="mt-1 font-medium">Motorista por diária</p><p className="text-muted">Feira de Santana, 5 dias</p><p className="mt-1.5 text-lg font-semibold">R$ 250,00 por dia</p>
          </div>
        </div>
      </section>

      <section className="wrap band">
        <h2>Como funciona</h2>
        <Steps items={[
          [ClipboardList, "A empresa publica", "Informa o local, as datas, a função e o valor."],
          [Smartphone, "O profissional vê", `A oferta chega ao ${APP_NAME}, no celular.`],
          [Handshake, "Os dois combinam", "O profissional se candidata e a empresa escolhe."],
          [PackageCheck, "O serviço é feito", "Tudo fica registrado, com comprovante."],
        ]} />
      </section>

      <section className="wrap grid gap-6 md:grid-cols-2">
        {([
          ["Para empresas", ["Profissionais com documentos analisados", "Taxa mostrada antes de contratar", "Extrato e comprovante de cada serviço"], "/para-empresas"],
          ["Para profissionais", ["Local, datas e valor antes de aceitar", "Você escolhe o que quer fazer", "Seus ganhos sempre à vista"], "/para-profissionais"],
        ] as const).map(([title, items, href]) => (
          <div key={href} className="flex flex-col items-start rounded-3xl border border-[#e6e6e6] p-7 md:p-10">
            <h2 className="md:text-3xl!">{title}</h2><Checks items={[...items]} />
            <Link href={href} className="btn-line mt-8">Saiba mais</Link>
          </div>
        ))}
      </section>

      <section className="wrap band pb-0!">
        <h2>O que você pode contratar</h2>
        <ul className="mt-8 grid gap-x-10 md:grid-cols-2">
          {siteServices.map((s) => (
            <li key={s.slug} className="border-b border-[#e6e6e6]"><Link href={`/servicos/${s.slug}`} className="group flex min-h-20 items-center justify-between gap-4 py-4 text-lg font-medium hover:text-brand-dark">{s.name}<ArrowRight aria-hidden className="size-5 shrink-0 text-brand-dark" /></Link></li>
          ))}
        </ul>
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
