import type { Metadata } from "next";
import Link from "next/link";
import { SLOGAN } from "@/lib/brand";
import { signIn } from "../actions";
import { AuthForm } from "../auth-form";
import { FirstRun } from "./first-run";

export const metadata: Metadata = { title: "Entrar" };

export default async function Page({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  return (
    <>
      {!erro && <FirstRun />}
      <div className="over">
        <h1 className="md:mb-0">Acesse sua conta</h1>
        <p className="headline">{SLOGAN[0]} <span className="whitespace-nowrap text-brand">{SLOGAN[1]}</span></p>
        <AuthForm action={signIn} button="Entrar" remember notice={erro === "link" ? "Este link expirou ou já foi usado. Peça um novo." : undefined} fields={[
          { name: "email", label: "CPF ou e-mail", type: "text", autoComplete: "username" },
          { name: "password", label: "Senha", type: "password", autoComplete: "current-password" },
        ]} />
        <Link href="/criar-conta" className="btn-line mt-3 w-full">Criar minha conta</Link>
      </div>
    </>
  );
}
