import type { Metadata } from "next";
import Link from "next/link";
import { signUp } from "../actions";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Criar conta" };

export default async function Page({ searchParams }: { searchParams: Promise<{ perfil?: string }> }) {
  const { perfil } = await searchParams, chosen = perfil === "empresa" || perfil === "transportador" ? perfil : "profissional";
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
          {[["transportador", "Transportador autônomo (TAC)", "Agregue seu veículo: tenho carro, bongo, van ou caminhão e faço cargas"], ["profissional", "Motorista ou ajudante", "Dirijo o veículo da empresa ou acompanho entregas"], ["empresa", "Empresa contratante", "Preciso de motorista, ajudante ou veículo"]].map(([v, label, hint]) => (
            <label key={v} className="flex min-h-11 items-start gap-3 py-2"><input type="radio" name="perfil" value={v} defaultChecked={v === chosen} className="mt-0.5 size-5 shrink-0 accent-brand-dark" /><span><span className="block font-medium">{label}</span><span className="block text-sm text-muted">{hint}</span></span></label>
          ))}
        </fieldset>
        <label className="flex items-start gap-3"><input type="checkbox" name="privacy" required className="mt-1 size-5 shrink-0 accent-brand-dark" /><span>Li o <Link href="/privacidade" target="_blank" className="underline">aviso de privacidade</Link></span></label>
      </AuthForm>
      <p className="mt-4">Já tem conta? <Link href="/login" className="inline-flex min-h-11 items-center font-semibold underline">Entrar</Link></p>
    </>
  );
}
