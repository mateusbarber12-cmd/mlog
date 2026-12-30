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
      <h1>Acesse sua conta</h1>
      <AuthForm action={signIn} button="Entrar" notice={erro === "link" ? "Este link expirou ou já foi usado. Peça um novo." : undefined} fields={[
        { name: "email", label: "CPF ou e-mail", type: "text", autoComplete: "username" },
        { name: "password", label: "Senha", type: "password", autoComplete: "current-password" },
      ]}>
        <Link href="/recuperar-senha" className="-my-2.5 ml-auto flex min-h-11 items-center text-sm font-medium text-brand-dark">Esqueci minha senha</Link>
      </AuthForm>
      <p className="mt-auto flex flex-wrap items-center justify-center gap-x-1.5 pt-6 text-sm text-muted">Ainda não tem conta? <Link href="/criar-conta" className="inline-flex min-h-11 items-center font-semibold text-brand-dark">Criar conta</Link></p>
    </>
  );
}
