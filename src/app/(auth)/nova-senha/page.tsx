import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAccount } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { setPassword } from "../actions";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Nova senha" };

export default async function Page() {
  const account = await getAccount();
  if (!account) redirect("/login?erro=link");
  // Com duas etapas ativas, a senha só muda depois do código.
  if (account.roles.length && !account.verified && (await (await createClient()).auth.mfa.listFactors()).data?.totp.length) redirect("/verificar?volta=senha");
  return (
    <>
      <h1 className="text-4xl">Criar nova senha</h1>
      <p className="mt-3">Conta: {account.email}. Use pelo menos 10 caracteres, com letras e números.</p>
      <AuthForm action={setPassword} button="Salvar senha" fields={[
        { name: "password", label: "Nova senha", type: "password", autoComplete: "new-password" },
        { name: "confirm", label: "Repita a senha", type: "password", autoComplete: "new-password" },
      ]} />
    </>
  );
}
