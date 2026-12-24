import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacidade" };

export default function Page() {
  return (
    <article className="wrap max-w-3xl py-12 text-lg md:py-20 [&_h2]:mt-8 [&_h2]:text-2xl [&_p]:mt-3">
      <h1 className="text-4xl">Aviso de privacidade do site</h1>
      <h2>O que coletamos</h2>
      <p>No formulário de contato: perfil, nome, empresa, telefone, e-mail, cidade e mensagem. O site não usa cookies de publicidade nem de medição. Usamos só os cookies necessários para manter o acesso de quem entra na plataforma.</p>
      <h2>Para que usamos</h2>
      <p>Para responder ao seu contato e orientar sobre o cadastro. Só a equipe autorizada da MLOG vê essas informações.</p>
      <h2>Seus direitos</h2>
      <p>Você pode pedir acesso, correção ou exclusão dos seus dados pela <Link href="/contato?perfil=outro" className="underline">página de contato</Link>.</p>
    </article>
  );
}
