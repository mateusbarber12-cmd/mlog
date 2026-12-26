import type { Metadata } from "next";
import Link from "next/link";
import { DeletionTerms } from "@/components/deletion-terms";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: "Excluir conta", description: `Como excluir sua conta do ${APP_NAME} e quais dados são apagados.` };

export default async function Page({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  if ((await searchParams).ok) return <section className="wrap py-20 md:py-28"><h1>Sua conta foi excluída</h1><p className="lead">Obrigado pelo tempo com a gente. Se quiser voltar, é só criar uma nova conta ou falar com a MLOG.</p><Link href="/" className="btn-main mt-8">Ir para o início</Link></section>;
  return (
    <article className="wrap max-w-3xl py-12 leading-relaxed md:py-20 [&_h2]:mt-12 [&_h2]:text-2xl!">
      <h1 className="text-4xl!">Excluir sua conta do {APP_NAME}</h1>
      <p className="lead">Você mesmo exclui a conta da MLOG, pelo aplicativo ou pelo site.</p>
      <h2>Como excluir</h2>
      <ol className="mt-4 list-decimal space-y-2 pl-5"><li>Entre na sua conta.</li><li>Abra Perfil ou Cadastro e desça até o fim da página.</li><li>Toque em Excluir minha conta.</li><li>Digite sua senha e confirme.</li></ol>
      <Link href="/conta/excluir" className="btn-main mt-7">Entrar e excluir</Link>
      <p className="mt-6">Não consegue entrar ou só deixou seu contato no banco de talentos? Peça a exclusão pela <Link href="/contato?perfil=outro" className="underline">página de contato</Link>, com o mesmo e-mail usado antes.</p>
      <h2>O que acontece com seus dados</h2>
      <div className="mt-5"><DeletionTerms /></div>
    </article>
  );
}
