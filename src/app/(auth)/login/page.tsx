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
        { name: "email", label: "E-mail", type: "email", autoComplete: "username" },
        { name: "password", label: "Senha", type: "password", autoComplete: "current-password" },
      ]} />
      <Link href="/recuperar-senha" className="mt-4 inline-flex min-h-11 items-center underline">Esqueci minha senha</Link>
      <p>Ainda não tem cadastro? <Link href="/criar-conta" className="inline-flex min-h-11 items-center font-semibold underline">Criar conta</Link></p>
      <p><Link href="/bem-vindo" className="inline-flex min-h-11 items-center underline">Conhecer o aplicativo</Link></p>
    </>
  );
}
