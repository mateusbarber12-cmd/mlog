import type { Metadata } from "next";
import Link from "next/link";
import { signIn } from "../actions";
import { AuthForm } from "../auth-form";
import { FirstRun } from "./first-run";

export const metadata: Metadata = { title: "Entrar" };

export default async function Page({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  return (
    <>
      {!erro && <FirstRun />}
      <h1 className="text-4xl">Entrar</h1>
      <AuthForm action={signIn} button="Entrar" notice={erro === "link" ? "Este link expirou ou já foi usado. Peça um novo." : undefined} fields={[
        { name: "email", label: "CPF ou e-mail", type: "text", autoComplete: "username" },
        { name: "password", label: "Senha", type: "password", autoComplete: "current-password" },
      ]} />
      <Link href="/recuperar-senha" className="mt-2 flex min-h-11 items-center justify-center text-xl font-semibold text-brand-dark underline underline-offset-4">Esqueci minha senha</Link>
      <div className="mt-3 border-t border-line pt-4 text-center"><p className="text-lg">Ainda não tem cadastro?</p><Link href="/criar-conta" className="btn-line mt-3 w-full text-xl font-semibold">Criar conta grátis</Link></div>
      <Link href="/bem-vindo" className="mt-2 flex min-h-11 items-center justify-center text-lg underline underline-offset-4">Conhecer o aplicativo</Link>
    </>
  );
}
