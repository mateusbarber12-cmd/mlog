import { Banknote, CalendarCheck, HandCoins, MapPin, PackageCheck, Search, Star, Truck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import ganhos from "@/assets/app-ganhos.png";
import ofertas from "@/assets/app-ofertas.png";
import servico from "@/assets/app-servico.png";
import motorista from "@/assets/motorista.jpg";
import { AppScreen, Checks, Closing, Faq, HeroPhoto, Steps } from "@/components/site-blocks";
import { StepArt } from "@/components/step-art";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: "Trabalho para motorista e ajudante na Bahia", description: "Ofertas por diária ou viagem para motorista e ajudante com MEI ou CNPJ. Veja pelo celular e escolha." };

export default function Page() {
  return (
    <>
      <section className="panel-top panel bg-peach">
        <div className="grid items-stretch gap-10 lg:grid-cols-[1.02fr_1fr] lg:gap-6">
          <div className="self-center px-5 sm:px-8 lg:py-16 lg:pl-[max(2rem,calc((100%-34rem)))] lg:pr-4">
            <h1>As <span className="hl">ofertas</span> da sua região no seu <span className="hl">celular</span></h1>
            <p className="lead">No {APP_NAME}, você vê o local, as datas e o valor antes de aceitar. E escolhe o que vale a pena.</p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link href="/criar-conta?perfil=transportador" className="btn-main">Agregar meu veículo</Link>
              <Link href="/criar-conta?perfil=profissional" className="btn-line">Sou motorista ou ajudante</Link>
            </div>
          </div>
          <HeroPhoto src={motorista} alt="Motorista com a polo da Mlog ao lado de um caminhão branco" position="object-[46%_30%]" />
        </div>
      </section>
      <section className="wrap pt-10">
        <Steps items={[
          [Search, "Candidate-se", "Escolha as ofertas que fazem sentido para você."],
          [Truck, "Faça o serviço", "Registre o início e siga o combinado com a empresa."],
          [PackageCheck, "Envie o comprovante", "A empresa confere e confirma a conclusão."],
          [Banknote, "Receba por Pix", "O repasse é feito na conta que você cadastrou."],
        ]} />
      </section>
      <section className="wrap band">
        <div className="mx-auto max-w-3xl text-center"><h2>Por que participar da <span className="hl">Mlog</span></h2><p className="lead mx-auto">Você é prestador de serviço e decide quando, onde e o que aceitar.</p></div>
        <Steps plain items={[
          [HandCoins, "Sem desconto no seu valor", "A taxa da MLOG é cobrada da empresa, por fora."],
          [CalendarCheck, "Sua agenda, suas regras", "Aceite só os dias que cabem na sua rotina."],
          [MapPin, "Perto de você", "Você marca as cidades onde quer trabalhar."],
          [Star, "Seu trabalho aparece", "Serviços concluídos e boas notas valem pontos. Quem tem mais pontos aparece primeiro para a empresa."],
        ]} />
      </section>
      <section className="panel bg-[#eef4f9]">
        <div className="wrap band">
          <h2 className="text-center">Três passos para <span className="hl">começar</span></h2>
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {([["form", "1. Crie sua conta", "Informe seus dados, o que você faz e onde atende."], ["review", "2. Envie os documentos", "A equipe da MLOG confere e avisa por e-mail quando aprovar."], ["road", "3. Escolha as ofertas", `Abra o ${APP_NAME} e candidate-se.`]] as const).map(([art, name, text]) => (
              <li key={art} className="rounded-3xl bg-white p-6 md:p-8"><StepArt kind={art} /><h3 className="mt-6 text-xl!">{name}</h3><p className="mt-2 leading-relaxed text-muted">{text}</p></li>
            ))}
          </ol>
          <div className="mt-10 text-center"><Link href="/criar-conta?perfil=profissional" className="btn-main">Quero trabalhar</Link></div>
        </div>
      </section>
      <section className="overflow-hidden">
        <div className="wrap band">
          <h2>Tudo pelo <span className="hl">{APP_NAME}</span></h2>
          <p className="lead">Da oferta ao pagamento, você acompanha cada passo pelo celular.</p>
          <ul tabIndex={0} aria-label="Telas do aplicativo" className="-mx-5 mt-10 flex snap-x gap-7 overflow-x-auto px-5 pb-10 lg:justify-between">
            {([[ofertas, "Escolha a oferta", "Local, datas e valor antes de se candidatar."], [servico, "Faça o serviço", "Rota, contato da empresa e comprovante."], [ganhos, "Acompanhe os ganhos", "O que foi liberado e o que falta receber."]] as const).map(([src, name, text]) => (
              <li key={name} className="w-[262px] shrink-0 snap-center"><AppScreen src={src} alt={`Tela do ${APP_NAME}: ${name.toLowerCase()}`} /><h3 className="mt-6">{name}</h3><p className="mt-1.5 leading-relaxed text-muted">{text}</p></li>
            ))}
          </ul>
          <p className="text-sm text-muted">Telas com dados de exemplo. Os valores não são uma promessa de ganho.</p>
        </div>
      </section>
      <section className="wrap">
        <h2>O que separar para o cadastro</h2>
        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          <div className="rounded-3xl border border-[#e6e6e6] p-7"><h3 className="text-2xl!">Transportador (TAC)</h3><Checks items={["CNH válida, na categoria do veículo", "CRLV do veículo em dia", "RNTRC, o registro na ANTT", "CPF e comprovante de residência", "CNPJ ou MEI, para emitir nota fiscal"]} /></div>
          <div className="rounded-3xl border border-[#e6e6e6] p-7"><h3 className="text-2xl!">Motorista</h3><Checks items={["CNH válida, na categoria do veículo", "CPF e comprovante de residência", "Currículo e Carteira de Trabalho Digital", "CNPJ ou MEI, para emitir nota fiscal"]} /></div>
          <div className="rounded-3xl border border-[#e6e6e6] p-7"><h3 className="text-2xl!">Ajudante</h3><Checks items={["Documento com foto e CPF", "Comprovante de residência", "Currículo e Carteira de Trabalho Digital", "CNPJ ou MEI, para emitir nota fiscal", "Certificados de cursos, se tiver"]} /></div>
        </div>
        <p className="mt-6 text-muted">Envie os documentos só pela sua área na plataforma, nunca pelo formulário de contato.</p>
      </section>
      <section className="wrap pt-16 md:pt-24">
        <div className="grid items-center gap-10 rounded-3xl bg-peach p-8 md:p-14 lg:grid-cols-2">
          <div><h2><span className="hl">Agregue seu veículo</span> e receba cargas</h2><p className="lead">Tem carro, bongo, van ou caminhão? Cadastre-se como transportador autônomo (TAC). As cargas da sua região aparecem no celular, com a coleta, as paradas, os bairros e o valor.</p><Link href="/criar-conta?perfil=transportador" className="btn-main mt-8">Agregar meu veículo</Link></div>
          <Checks items={["Sem exclusividade: você escolhe as cargas", "Empresas também podem convidar o seu veículo", "Precisa de CRLV em dia e RNTRC", "O valor aparece antes de você aceitar"]} />
        </div>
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
        ["Preciso ter veículo próprio?", "Não. Na diária e na viagem, você pode dirigir o veículo da empresa. Se você tem moto, bongo, van ou caminhão, agregue como transportador autônomo (TAC) e receba cargas para fazer com ele."],
        ["O que é TAC?", "É o transportador autônomo de cargas: a pessoa que faz o transporte com o próprio veículo e tem registro na ANTT, o RNTRC. Na MLOG, você trabalha sem exclusividade e aceita só as cargas que quiser."],
        ["Preciso baixar um aplicativo?", `Não. O ${APP_NAME} abre pelo navegador do celular, sem passar por loja de aplicativos.`],
      ]} />
      <Closing title="Seu próximo serviço pode estar perto" href="/criar-conta?perfil=profissional" button="Quero trabalhar" />
    </>
  );
}
