import { FileCheck, PackageCheck, Smartphone, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Checks, Closing, Faq, Phone, Steps } from "@/components/site-blocks";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: "Trabalho para motorista e auxiliar na Bahia", description: "Ofertas para motorista, ajudante, auxiliar de logística e de serviços gerais. Veja pelo celular e escolha." };

export default function Page() {
  return (
    <>
      <section className="wrap grid items-center gap-10 py-12 md:py-16 lg:grid-cols-2">
        <div>
          <h1>As ofertas da sua região no seu celular</h1>
          <p className="lead">No {APP_NAME}, você vê o local, as datas e o valor antes de aceitar. E escolhe o que vale a pena.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/criar-conta?perfil=profissional" className="btn-main">Sou motorista</Link>
            <Link href="/criar-conta?perfil=profissional" className="btn-line">Sou ajudante ou auxiliar</Link>
          </div>
        </div>
        <div className="flex justify-center rounded-[2.5rem] bg-peach px-4 py-10"><Phone /></div>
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
      <section className="wrap">
        <h2>O que separar para o cadastro</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <div className="rounded-3xl border border-[#e6e6e6] p-7 md:p-10"><h3 className="text-2xl!">Motorista</h3><Checks items={["CNH válida, na categoria do veículo", "CPF e comprovante de residência", "CNPJ ou MEI, para emitir nota fiscal", "CRLV, se for usar veículo próprio", "RNTRC, quando exigido para o transporte"]} /></div>
          <div className="rounded-3xl border border-[#e6e6e6] p-7 md:p-10"><h3 className="text-2xl!">Ajudante e auxiliar</h3><Checks items={["Documento com foto e CPF", "Comprovante de residência", "CNPJ ou MEI, para emitir nota fiscal", "Certificados de cursos, se tiver"]} /></div>
        </div>
        <p className="mt-6 text-muted">Envie os documentos só pela sua área na plataforma, nunca pelo formulário de contato.</p>
      </section>
      <Faq title="Dúvidas de profissionais" items={[
        ["O profissional paga taxa?", "A taxa da MLOG é cobrada da empresa e somada ao valor do serviço. Ela não é descontada do valor do profissional."],
        ["Sou obrigado a aceitar as ofertas?", "Não. Você escolhe os serviços que quer fazer."],
        ["Estou desempregado. Posso me cadastrar?", "Pode, e é de graça. Seu cadastro entra no nosso banco de talentos. Criar a conta não garante trabalho: as ofertas dependem das empresas da sua região."],
        ["Ainda não tenho CNPJ ou MEI. E agora?", "Você pode criar a conta e preencher seus dados assim mesmo. O CNPJ ou MEI só é necessário para liberar seu cadastro para os serviços."],
        ["Posso trabalhar em mais de uma função?", "Sim. No cadastro, marque tudo o que você faz. As ofertas de cada função aparecem para você."],
        ["Preciso ter veículo próprio?", "Só no frete. Ajudantes e auxiliares não precisam de veículo. Na diária e na viagem, a empresa fornece o veículo."],
        ["Preciso baixar um aplicativo?", `Não. O ${APP_NAME} abre pelo navegador do celular, sem passar por loja de aplicativos.`],
      ]} />
      <Closing title="Seu próximo serviço pode estar perto" href="/criar-conta?perfil=profissional" button="Quero trabalhar" />
    </>
  );
}
