import { FileCheck, PackageCheck, Smartphone, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import ganhos from "@/assets/app-ganhos.png";
import inicio from "@/assets/app-inicio.png";
import ofertas from "@/assets/app-ofertas.png";
import servico from "@/assets/app-servico.png";
import { AppScreen, Checks, Closing, Faq, Steps } from "@/components/site-blocks";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: "Trabalho para motorista e ajudante na Bahia", description: "Ofertas por diária ou viagem para motorista e ajudante com MEI ou CNPJ. Veja pelo celular e escolha." };

export default function Page() {
  return (
    <>
      <section className="wrap grid items-center gap-10 py-12 md:py-16 lg:grid-cols-2">
        <div>
          <h1>As ofertas da sua região no seu celular</h1>
          <p className="lead">No {APP_NAME}, você vê o local, as datas e o valor antes de aceitar. E escolhe o que vale a pena.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/criar-conta?perfil=profissional" className="btn-main">Sou motorista</Link>
            <Link href="/criar-conta?perfil=profissional" className="btn-line">Sou ajudante</Link>
          </div>
        </div>
        <div className="flex flex-col items-center rounded-[2.5rem] bg-peach px-4 py-10"><AppScreen src={inicio} preload alt={`Tela inicial do ${APP_NAME}, com valor a receber, próximo serviço e ofertas`} /><p className="mt-5 text-sm text-muted">Tela com dados de exemplo</p></div>
      </section>
      <section className="wrap band">
        <h2>Como participar</h2>
        <Steps items={[
          [UserPlus, "Crie sua conta", "Informe seus dados e onde você atende."],
          [FileCheck, "Envie os documentos", "A MLOG confere e aprova o cadastro."],
          [Smartphone, "Escolha as ofertas", "Candidate-se às que combinam com você."],
          [PackageCheck, "Faça o serviço", "Envie o comprovante e acompanhe o que tem a receber."],
        ]} />
      </section>
      <section className="overflow-hidden bg-[#f7f7f7]">
        <div className="wrap band">
          <h2>Tudo pelo {APP_NAME}</h2>
          <p className="lead">Da oferta ao pagamento, você acompanha cada passo pelo celular.</p>
          <ul tabIndex={0} aria-label="Telas do aplicativo" className="-mx-5 mt-10 flex snap-x gap-7 overflow-x-auto px-5 pb-10 lg:justify-between">
            {([[ofertas, "Escolha a oferta", "Local, datas e valor antes de se candidatar."], [servico, "Faça o serviço", "Rota, contato da empresa e comprovante."], [ganhos, "Acompanhe os ganhos", "O que foi liberado e o que falta receber."]] as const).map(([src, name, text]) => (
              <li key={name} className="w-[262px] shrink-0 snap-center"><AppScreen src={src} alt={`Tela do ${APP_NAME}: ${name.toLowerCase()}`} /><h3 className="mt-6">{name}</h3><p className="mt-1.5 leading-relaxed text-muted">{text}</p></li>
            ))}
          </ul>
          <p className="text-sm text-muted">Telas com dados de exemplo. Os valores não são uma promessa de ganho.</p>
        </div>
      </section>
      <section className="wrap pt-16 md:pt-24">
        <h2>O que separar para o cadastro</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <div className="rounded-3xl border border-[#e6e6e6] p-7 md:p-10"><h3 className="text-2xl!">Motorista</h3><Checks items={["CNH válida, na categoria do veículo", "CPF e comprovante de residência", "CNPJ ou MEI, para emitir nota fiscal", "CRLV, se for usar veículo próprio", "RNTRC, quando exigido para o transporte"]} /></div>
          <div className="rounded-3xl border border-[#e6e6e6] p-7 md:p-10"><h3 className="text-2xl!">Ajudante</h3><Checks items={["Documento com foto e CPF", "Comprovante de residência", "CNPJ ou MEI, para emitir nota fiscal", "Certificados de cursos, se tiver"]} /></div>
        </div>
        <p className="mt-6 text-muted">Envie os documentos só pela sua área na plataforma, nunca pelo formulário de contato.</p>
      </section>
      <section className="wrap pt-16 md:pt-24">
        <div className="flex flex-col items-start justify-between gap-7 rounded-3xl border border-[#e6e6e6] p-8 md:flex-row md:items-center md:p-14">
          <div><h2>Procura vaga em outra função?</h2><p className="lead mt-3!">Depósito, empilhadeira, conferência, controle de acesso ou serviços gerais: entre no banco de talentos. Não precisa de MEI.</p></div>
          <Link href="/contato?perfil=vaga" className="btn-line shrink-0">Deixar meu contato</Link>
        </div>
      </section>
      <Faq title="Dúvidas de profissionais" items={[
        ["O profissional paga taxa?", "A taxa da MLOG é cobrada da empresa e somada ao valor do serviço. Ela não é descontada do valor do profissional."],
        ["Sou obrigado a aceitar as ofertas?", "Não. Você escolhe os serviços que quer fazer."],
        ["Estou desempregado. Posso me cadastrar?", "Pode, e é de graça. Se você tem MEI ou CNPJ, crie sua conta para ver diárias e viagens. Se procura vaga em outra função, deixe seu contato no banco de talentos. Nenhum dos dois garante trabalho."],
        ["Ainda não tenho CNPJ ou MEI. E agora?", "Você pode criar a conta e preencher seus dados assim mesmo. O CNPJ ou MEI só é necessário para liberar seu cadastro para os serviços."],
        ["Posso trabalhar em mais de uma função?", "Sim. No cadastro, marque tudo o que você faz. As ofertas de cada função aparecem para você."],
        ["Preciso ter veículo próprio?", "Só no frete. Ajudantes não precisam de veículo. Na diária e na viagem, a empresa fornece o veículo."],
        ["Preciso baixar um aplicativo?", `Não. O ${APP_NAME} abre pelo navegador do celular, sem passar por loja de aplicativos.`],
      ]} />
      <Closing title="Seu próximo serviço pode estar perto" href="/criar-conta?perfil=profissional" button="Quero trabalhar" />
    </>
  );
}
