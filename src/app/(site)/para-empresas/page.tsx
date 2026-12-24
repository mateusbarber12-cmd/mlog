import type { Metadata } from "next";
import Link from "next/link";
import { Faq, Steps } from "@/components/site-blocks";

export const metadata: Metadata = { title: "Para empresas", description: "Publique cargas e encontre motoristas e ajudantes em Salvador e Região Metropolitana." };

export default function Page() {
  return (
    <>
      <section className="bg-brand"><div className="wrap py-16 md:py-24">
        <h1 className="max-w-3xl text-4xl md:text-5xl">Publique a carga e escolha quem vai transportar</h1>
        <p className="mt-5 max-w-2xl text-lg">Motoristas compatíveis veem sua oferta, se candidatam e você decide. O acompanhamento e o financeiro ficam no mesmo lugar.</p>
        <Link href="/contato?perfil=empresa" className="btn-dark mt-8">Falar com a MLOG</Link>
      </div></section>
      <section className="wrap py-16 md:py-20">
        <h2 className="text-3xl md:text-4xl">Como sua empresa contrata</h2>
        <Steps items={[
          ["Cadastro", "Envie os dados da empresa. A MLOG analisa antes de liberar o acesso."],
          ["Publicação", "Descreva a carga, o trajeto, o horário, o veículo e o valor."],
          ["Escolha", "Compare os motoristas interessados e selecione um."],
          ["Entrega", "Confira o comprovante e confirme a conclusão do serviço."],
        ]} />
      </section>
      <section className="bg-soft"><div className="wrap grid gap-10 py-16 md:grid-cols-2 md:py-20">
        <div>
          <h2 className="text-3xl md:text-4xl">Você sabe quanto paga e para quem</h2>
          <p className="mt-4 text-lg">A taxa da MLOG é somada ao valor do serviço e aparece separada. O percentual depende do contrato da sua empresa.</p>
        </div>
        <dl className="bg-white p-6 text-lg">
          <div className="flex justify-between gap-4 py-3"><dt>Valor do motorista</dt><dd className="tabular-nums">R$ 500,00</dd></div>
          <div className="flex justify-between gap-4 py-3"><dt>Taxa MLOG</dt><dd className="tabular-nums">R$ 50,00</dd></div>
          <div className="flex justify-between gap-4 border-t-2 border-ink py-3 text-2xl font-semibold"><dt>Total</dt><dd className="tabular-nums">R$ 550,00</dd></div>
          <p className="mt-2 text-base text-muted">Exemplo ilustrativo, com taxa de 10%.</p>
        </dl>
      </div></section>
      <section className="wrap py-16 md:py-20">
        <h2 className="text-3xl md:text-4xl">Dúvidas de empresas</h2>
        <Faq items={[
          ["Que tipo de serviço posso pedir?", "O início será com fretes feitos por motoristas com veículo próprio. Se você precisa de motorista ou ajudante por diária, conte no contato: essa modalidade está em preparação."],
          ["Outras empresas veem minhas cargas e valores?", "Não. Cada empresa acessa só os próprios serviços. As ofertas abertas aparecem apenas para motoristas compatíveis."],
          ["Como os motoristas são avaliados?", "A MLOG confere os documentos no cadastro. Depois de cada serviço, a empresa pode avaliar o motorista."],
        ]} />
      </section>
    </>
  );
}
