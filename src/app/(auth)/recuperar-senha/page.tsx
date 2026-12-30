import type { Metadata } from "next";
import Link from "next/link";
import { requestReset } from "../actions";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Recuperar senha" };

export default function Page() {
  return (
    <div className="over">
      <h1>Recuperar senha</h1>
      <p className="mt-3">Informe o CPF ou o e-mail da sua conta. O link vai para o e-mail cadastrado.</p>
      <AuthForm action={requestReset} button="Enviar link" sentText="Se houver uma conta com esses dados, o link chegará ao e-mail cadastrado em alguns minutos. Confira também a caixa de spam."
        fields={[{ name: "email", label: "CPF ou e-mail", type: "text", autoComplete: "username" }]} />
      <Link href="/login" className="btn-line mt-3 w-full">Voltar para entrar</Link>
    </div>
  );
}
