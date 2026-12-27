import type { Metadata } from "next";
import Link from "next/link";
import { signUp } from "../actions";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Criar conta" };

export default async function Page({ searchParams }: { searchParams: Promise<{ perfil?: string }> }) {
  const company = (await searchParams).perfil === "empresa";
  return (
    <>
      <h1 className="text-4xl">Criar conta</h1>
      <AuthForm action={signUp} button="Criar conta" sentText="Enviamos um link para o seu e-mail. Abra o link para continuar o cadastro. Se não achar, olhe o spam. Se você já tem conta, entre com sua senha." fields={[
        { name: "name", label: "Seu nome", type: "text", autoComplete: "name" },
        { name: "email", label: "E-mail", type: "email", autoComplete: "username" },
        { name: "password", label: "Senha (10 caracteres, com letras e números)", type: "password", autoComplete: "new-password" },
      ]}>
        <fieldset>
          <legend className="label">Quero me cadastrar como</legend>
          {[["profissional", "Motorista ou ajudante, com CNPJ ou MEI", !company], ["empresa", "Empresa contratante", company]].map(([v, label, on]) => (
            <label key={String(v)} className="flex min-h-11 items-center gap-3"><input type="radio" name="perfil" value={String(v)} defaultChecked={Boolean(on)} className="size-5 accent-brand-dark" />{label}</label>
          ))}
        </fieldset>
        <label className="flex items-start gap-3"><input type="checkbox" name="privacy" required className="mt-1 size-5 shrink-0 accent-brand-dark" /><span>Li o <Link href="/privacidade" target="_blank" className="underline">aviso de privacidade</Link></span></label>
      </AuthForm>
      <p className="mt-4">Já tem conta? <Link href="/login" className="inline-flex min-h-11 items-center font-semibold underline">Entrar</Link></p>
    </>
  );
}
