import type { Metadata } from "next";
import Link from "next/link";
import { Faq, Steps } from "@/components/site-blocks";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: "Para motoristas e ajudantes", description: "Veja ofertas na sua região e escolha os serviços que quer fazer." };

export default function Page() {
  return (
    <>
      <section className="bg-ink text-white"><div className="wrap py-16 md:py-24">
        <h1 className="max-w-3xl text-4xl md:text-5xl">As ofertas da sua região no seu celular</h1>
        <p className="mt-5 max-w-2xl text-lg">O {APP_NAME} é o aplicativo da MLOG para motoristas. Veja local, datas e valor antes de aceitar. Você escolhe os serviços e acompanha o que tem a receber.</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link href="/criar-conta?perfil=profissional" className="btn-main">Sou motorista</Link>
          <Link href="/criar-conta?perfil=profissional" className="btn border-2 border-white hover:bg-white hover:text-ink">Sou ajudante</Link>
        </div>
      </div></section>
      <section className="wrap py-16 md:py-20">
        <h2 className="text-3xl md:text-4xl">Como participar</h2>
        <Steps items={[
          ["Contato", "Conte quem você é, onde atua e que veículos sabe conduzir."],
          ["Cadastro", "Quando o cadastro abrir, envie seus documentos para análise."],
          ["Ofertas", "Com o cadastro aprovado, veja as ofertas compatíveis e se candidate."],
          ["Serviço", "Registre coleta e entrega pelo celular e acompanhe seu pagamento."],
        ]} />
      </section>
      <section className="bg-soft"><div className="wrap py-16 md:py-20">
        <h2 className="text-3xl md:text-4xl">O que separar para o cadastro</h2>
        <div className="mt-8 grid gap-8 md:grid-cols-2">
          <div><h3 className="text-2xl">Motorista</h3><ul className="mt-3 list-disc space-y-2 pl-5 text-lg"><li>CNH dentro da validade, com a categoria do veículo</li><li>CPF e comprovante de residência</li><li>CNPJ ou MEI, para emitir nota fiscal</li><li>CRLV, se for usar veículo próprio</li><li>RNTRC, quando exigido para o transporte</li></ul></div>
          <div><h3 className="text-2xl">Ajudante</h3><ul className="mt-3 list-disc space-y-2 pl-5 text-lg"><li>Documento com foto e CPF</li><li>Comprovante de residência</li><li>Certificados de cursos, se tiver</li></ul></div>
        </div>
        <p className="mt-6 text-muted">Envie os documentos só pela sua área na plataforma, nunca pelo formulário de contato.</p>
      </div></section>
      <section className="wrap py-16 md:py-20">
        <h2 className="text-3xl md:text-4xl">Dúvidas de profissionais</h2>
        <Faq items={[
          ["O motorista paga taxa?", "A taxa da MLOG é cobrada da empresa e somada ao valor do serviço. Ela não é descontada do valor do motorista."],
          ["Sou obrigado a aceitar as ofertas?", "Não. Você escolhe os serviços que quer fazer."],
          ["Preciso ter veículo próprio?", "Não para todos os serviços. Na diária e na viagem, a empresa fornece o veículo. No frete, o motorista usa o próprio."],
          ["Preciso baixar um aplicativo?", `O ${APP_NAME} vai abrir pelo navegador do celular, sem ocupar espaço com download em loja. Ele está em desenvolvimento.`],
        ]} />
      </section>
    </>
  );
}
