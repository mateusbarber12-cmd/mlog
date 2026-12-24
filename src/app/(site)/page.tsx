import Link from "next/link";
import { Faq, Steps } from "@/components/site-blocks";
import { WorkerScene } from "@/components/worker-scene";
import { APP_NAME } from "@/lib/brand";

export default function Home() {
  return (
    <>
      <section className="bg-soft lg:-mt-21 lg:pt-21">
        <div className="wrap grid items-end gap-8 pt-10 lg:grid-cols-[1.05fr_1fr] lg:pt-6">
          <div className="lg:self-center lg:pb-10">
            <h1 className="text-4xl sm:text-5xl lg:text-6xl">Gente pronta para sua <span className="text-[#c24e00]">operação</span>. Trabalho certo para o <span className="text-[#c24e00]">motorista</span>.</h1>
            <p className="mt-5 max-w-xl text-lg">A MLOG conecta empresas a motoristas e ajudantes em Salvador e Região Metropolitana, por diária ou por viagem.</p>
            <div className="mt-8 flex flex-col gap-3 sm:max-w-xs">
              <Link href="/criar-conta?perfil=empresa" className="btn-main">Quero contratar</Link>
              <Link href="/criar-conta?perfil=profissional" className="btn-line">Quero ser motorista</Link>
            </div>
          </div>
          <WorkerScene />
        </div>
      </section>

      <section className="wrap py-16 md:py-24">
        <h2 className="text-3xl md:text-4xl">Da publicação à entrega</h2>
        <Steps items={[
          ["A empresa publica", "Informa o serviço, o local, as datas, o tipo de veículo e o valor."],
          ["O motorista vê", `A oferta aparece no ${APP_NAME} para quem atende a região e tem a habilitação pedida.`],
          ["Os dois combinam", "O motorista se candidata e a empresa escolhe com quem vai trabalhar."],
          ["O serviço é registrado", "Cada etapa fica no sistema, com comprovante e valores à vista."],
        ]} />
      </section>

      <section className="grid md:grid-cols-2">
        <div className="bg-soft px-4 py-14 sm:px-6 md:px-12 md:py-20">
          <div className="mx-auto max-w-lg md:mr-0">
            <h2 className="text-3xl">Para empresas</h2>
            <p className="mt-4 text-lg">Contrate por diária ou viagem quando a demanda aparecer e acompanhe cada serviço em um só lugar.</p>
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
              <li>Local, datas e valor visíveis antes de aceitar</li>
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
          ["A plataforma já está funcionando?", "Estamos preparando a abertura. Você já pode criar sua conta e enviar o cadastro para análise."],
          ["Onde a MLOG atende?", "Começamos por Salvador e Região Metropolitana. Depois vamos ampliar para outras cidades da Bahia."],
          ["Quem define o valor do serviço?", "A empresa informa o valor ao publicar o serviço, respeitando o mínimo definido pela MLOG. O motorista vê esse valor antes de aceitar."],
          ["Como a MLOG é remunerada?", "Por uma taxa administrativa paga pela empresa, mostrada separada do valor do motorista."],
        ]} />
      </section>
    </>
  );
}
