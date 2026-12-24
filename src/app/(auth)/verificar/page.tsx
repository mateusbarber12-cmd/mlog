import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAccount } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../actions";
import { CodeForm, Setup } from "./forms";

export const metadata: Metadata = { title: "Confirmação em duas etapas" };

export default async function Page({ searchParams }: { searchParams: Promise<{ volta?: string }> }) {
  const account = await getAccount();
  if (!account) redirect("/login");
  if (!account.roles.length) redirect("/conta");
  if (account.verified) redirect("/admin");
  const { data, error } = await (await createClient()).auth.mfa.listFactors();
  if (error) throw error;
  const volta = (await searchParams).volta === "senha" ? "senha" : "";
  return (
    <>
      <h1 className="text-4xl">Confirmação em duas etapas</h1>
      {data.totp.length ? <><p className="mt-3">Abra o aplicativo autenticador e informe o código da MLOG.</p><CodeForm volta={volta} /><p className="mt-4">Trocou de celular? Peça a um administrador para refazer sua configuração.</p></> : <Setup volta={volta} />}
      <form action={signOut}><button className="mt-2 min-h-11 underline">Entrar com outra conta</button></form>
    </>
  );
}
