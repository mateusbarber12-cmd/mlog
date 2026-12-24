import type { Metadata } from "next";
import { requestReset } from "../actions";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Recuperar senha" };

export default function Page() {
  return (
    <>
      <h1 className="text-4xl">Recuperar senha</h1>
      <p className="mt-3">Informe o e-mail da sua conta para receber o link.</p>
      <AuthForm action={requestReset} button="Enviar link" sentText="Se houver uma conta com esse e-mail, o link chegará em alguns minutos. Confira também a caixa de spam."
        fields={[{ name: "email", label: "E-mail", type: "email", autoComplete: "username" }]} />
    </>
  );
}
