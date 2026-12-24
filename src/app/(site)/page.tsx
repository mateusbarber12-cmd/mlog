import Link from "next/link";
import { Faq, Steps, TruckScene } from "@/components/site-blocks";
import { APP_NAME } from "@/lib/brand";

export default function Home() {
  return (
    <>
      <section className="relative overflow-hidden bg-brand">
        <div className="wrap grid items-center gap-8 pt-12 lg:min-h-[30rem] lg:grid-cols-2 lg:pt-0">
          <div className="lg:py-16">
            <h1 className="text-4xl sm:text-5xl lg:text-6xl">Sua carga encontra o motorista certo</h1>
            <p className="mt-5 text-lg">A MLOG conecta empresas que têm carga a motoristas e ajudantes em Salvador e Região Metropolitana.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/contato?perfil=empresa" className="btn-dark">Tenho carga</Link>
              <Link href="/contato?perfil=motorista" className="btn-line">Sou motorista</Link>
            </div>
          </div>
          <div className="-mx-4 sm:-mx-6 lg:absolute lg:inset-y-0 lg:right-0 lg:mx-0 lg:w-[48%]"><TruckScene /></div>
        </div>
      </section>

      <section className="wrap py-16 md:py-24">
        <h2 className="text-3xl md:text-4xl">Do anúncio da carga à entrega</h2>
        <Steps items={[
          ["A empresa publica", "Informa origem, destino, horário, tipo de veículo e valor."],
          ["O motorista vê", `A oferta aparece no ${APP_NAME} para quem atende a região e tem o veículo pedido.`],
          ["Os dois combinam", "O motorista se candidata e a empresa escolhe com quem vai trabalhar."],
          ["A entrega é registrada", "Cada etapa fica no sistema, com comprovante e valores à vista."],
        ]} />
      </section>

      <section className="grid md:grid-cols-2">
        <div className="bg-soft px-4 py-14 sm:px-6 md:px-12 md:py-20">
          <div className="mx-auto max-w-lg md:mr-0">
            <h2 className="text-3xl">Para empresas</h2>
            <p className="mt-4 text-lg">Publique cargas quando precisar e acompanhe cada serviço em um só lugar.</p>
            <ul className="mt-6 list-disc space-y-2 pl-5">
              <li>Motoristas com cadastro e documentos analisados</li>
              <li>Taxa da MLOG mostrada antes da contratação</li>
              <li>Comprovantes e extrato por serviço</li>
            </ul>
            <Link href="/para-empresas" className="btn-dark mt-8">Ver como funciona</Link>
          </div>
        </div>
        <div className="bg-ink px-4 py-14 text-white sm:px-6 md:px-12 md:py-20">
          <div className="max-w-lg max-md:mx-auto">
            <h2 className="text-3xl">Para motoristas e ajudantes</h2>
            <p className="mt-4 text-lg">Com o {APP_NAME}, veja as ofertas da sua região pelo celular e escolha as que valem a pena para você.</p>
            <ul className="mt-6 list-disc space-y-2 pl-5">
              <li>Origem, destino e valor visíveis antes de aceitar</li>
              <li>Você decide se aceita ou recusa</li>
              <li>Seus ganhos e valores a receber no extrato</li>
            </ul>
            <Link href="/para-profissionais" className="btn-main mt-8">Quero participar</Link>
          </div>
        </div>
      </section>

      <section className="wrap py-16 md:py-24">
        <h2 className="text-3xl md:text-4xl">Dúvidas comuns</h2>
        <Faq items={[
          ["A plataforma já está funcionando?", "Estamos preparando a abertura. Deixe seu contato e a equipe da MLOG fala com você sobre o cadastro."],
          ["Onde a MLOG atende?", "Começamos por Salvador e Região Metropolitana. Depois vamos ampliar para outras cidades da Bahia."],
          ["Quem define o valor do serviço?", "A empresa informa o valor ao publicar a carga. O motorista vê esse valor antes de aceitar."],
          ["Como a MLOG é remunerada?", "Por uma taxa administrativa paga pela empresa, mostrada separada do valor do motorista."],
        ]} />
      </section>
    </>
  );
}
