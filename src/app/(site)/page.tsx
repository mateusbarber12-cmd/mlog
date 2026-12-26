import { ClipboardList, Handshake, PackageCheck, Smartphone } from "lucide-react";
import Link from "next/link";
import { Checks, Closing, Faq, Phone, Steps, Truck } from "@/components/site-blocks";
import { APP_NAME } from "@/lib/brand";

export default function Home() {
  return (
    <>
      <section className="wrap grid items-center gap-12 py-12 md:py-16 lg:grid-cols-[1fr_1.05fr]">
        <div>
          <h1>Motoristas e ajudantes para a sua operação</h1>
          <p className="lead">A MLOG conecta empresas a profissionais de transporte em Salvador e Região Metropolitana. Por diária ou por viagem.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/criar-conta?perfil=empresa" className="btn-main">Quero contratar</Link>
            <Link href="/criar-conta?perfil=profissional" className="btn-line">Quero trabalhar</Link>
          </div>
        </div>
        <div className="relative h-[470px] sm:h-[540px]">
          <div className="absolute inset-x-0 bottom-0 top-14 rounded-[2.5rem] bg-peach" />
          <Phone count={1} className="absolute right-5 top-0 origin-top-right max-sm:scale-[0.86] sm:right-12" />
          <Truck className="absolute bottom-7 left-3 w-[84%] sm:left-7 sm:w-[76%]" />
        </div>
      </section>

      <section className="wrap band">
        <h2>Como funciona</h2>
        <Steps items={[
          [ClipboardList, "A empresa publica", "Informa o local, as datas, o veículo e o valor."],
          [Smartphone, "O motorista vê", `A oferta chega ao ${APP_NAME}, no celular.`],
          [Handshake, "Os dois combinam", "O motorista se candidata e a empresa escolhe."],
          [PackageCheck, "O serviço é feito", "Tudo fica registrado, com comprovante."],
        ]} />
      </section>

      <section className="wrap grid gap-6 md:grid-cols-2">
        {([
          ["Para empresas", ["Profissionais com documentos analisados", "Taxa mostrada antes de contratar", "Extrato e comprovante de cada serviço"], "/para-empresas"],
          ["Para motoristas e ajudantes", ["Local, datas e valor antes de aceitar", "Você escolhe o que quer fazer", "Seus ganhos sempre à vista"], "/para-profissionais"],
        ] as const).map(([title, items, href]) => (
          <div key={href} className="flex flex-col items-start rounded-3xl border border-[#e6e6e6] p-7 md:p-10">
            <h2 className="md:text-3xl!">{title}</h2><Checks items={[...items]} />
            <Link href={href} className="btn-line mt-8">Saiba mais</Link>
          </div>
        ))}
      </section>

      <Faq title="Dúvidas comuns" items={[
        ["A plataforma já está funcionando?", "Estamos preparando a abertura. Você já pode criar sua conta e enviar o cadastro para análise."],
        ["Onde a MLOG atende?", "Começamos por Salvador e Região Metropolitana. Depois vamos ampliar para outras cidades da Bahia."],
        ["Quem define o valor do serviço?", "A empresa informa o valor ao publicar, respeitando o mínimo definido pela MLOG. O motorista vê esse valor antes de aceitar."],
        ["Como a MLOG é remunerada?", "Por uma taxa administrativa paga pela empresa, mostrada separada do valor do motorista."],
      ]} />
      <Closing title="Comece pelo seu cadastro" href="/criar-conta" button="Criar conta" />
    </>
  );
}
