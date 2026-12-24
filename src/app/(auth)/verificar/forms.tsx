"use client";
import { useActionState } from "react";
import { startTwoSteps, verifyTwoSteps } from "../actions";

export function CodeForm({ factor, volta }: { factor?: string; volta: string }) {
  const [state, run, pending] = useActionState(verifyTwoSteps, {});
  return (
    <form action={run} className="mt-6 grid gap-5">
      <input type="hidden" name="volta" value={volta} />{factor && <input type="hidden" name="factor" value={factor} />}
      <div><label className="label" htmlFor="code">Código de 6 números</label><input id="code" name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={7} className="field text-2xl tracking-widest" /></div>
      {state.error && <p role="alert" className="font-medium text-red-800">{state.error}</p>}
      <button className="btn-main disabled:opacity-60" disabled={pending}>{pending ? "Aguarde…" : "Confirmar"}</button>
    </form>
  );
}

export function Setup({ volta }: { volta: string }) {
  const [state, run, pending] = useActionState(startTwoSteps, {});
  if (!state.setup) return (
    <form action={run}>
      <p className="mt-3">A equipe da MLOG acessa dados pessoais e valores. Por isso, além da senha, o acesso pede um código do seu celular.</p>
      <p className="mt-3">Instale antes um aplicativo autenticador, como Google Authenticator ou Microsoft Authenticator.</p>
      {state.error && <p role="alert" className="mt-3 font-medium text-red-800">{state.error}</p>}
      <button className="btn-main mt-6 disabled:opacity-60" disabled={pending}>{pending ? "Aguarde…" : "Configurar agora"}</button>
    </form>
  );
  return (
    <>
      <p className="mt-3">Leia este código com o aplicativo autenticador.</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- imagem gerada na hora, embutida na página */}
      <img src={state.setup.qr} alt="Código QR para o aplicativo autenticador" width={200} height={200} className="mt-4 border border-line bg-white p-2" />
      <p className="mt-3">Sem câmera? Digite esta chave no aplicativo:<br /><code className="break-all font-semibold" data-testid="secret">{state.setup.secret}</code></p>
      <CodeForm factor={state.setup.id} volta={volta} />
    </>
  );
}
