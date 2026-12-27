"use client";
import { useActionState } from "react";
import { resendConfirmation } from "./actions";

/** Pede outro e-mail de confirmação, sem refazer o cadastro. */
export function ResendForm({ email }: { email: string }) {
  const [state, run, pending] = useActionState(resendConfirmation, {});
  return (
    <form action={run} className="mt-5">
      <input type="hidden" name="email" value={email} />
      <button className="btn-line disabled:opacity-60" disabled={pending}>{pending ? "Enviando…" : "Reenviar e-mail de confirmação"}</button>
      <p role="status" className="mt-3 font-medium">{!pending && state.sent && "Pedido feito. O e-mail deve chegar em alguns minutos. Olhe também o spam."}</p>
      {!pending && state.error && <p role="alert" className="font-medium text-red-800">{state.error}</p>}
    </form>
  );
}
