"use client";
import { Eye, EyeOff, LockKeyhole, Mail, UserRound } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import type { AuthState } from "./actions";
import { ResendForm } from "./resend-form";

const SAVED = "mlog-acesso";
type Field = { name: string; label: string; type: string; autoComplete: string };

/** Campo no estilo de aplicativo: ícone à esquerda e, na senha, o botão de mostrar. */
function AuthField({ f, value }: { f: Field; value?: string }) {
  const [shown, setShown] = useState(false), secret = f.type === "password", Icon = secret ? LockKeyhole : f.type === "email" ? Mail : UserRound;
  return (
    <div>
      <label htmlFor={f.name} className="label">{f.label}</label>
      <div className="relative">
        <Icon aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-[1.1rem] -translate-y-1/2 text-muted" />
        <input id={f.name} required className={`field pl-10! ${secret ? "pr-12!" : ""}`} name={f.name} type={secret && shown ? "text" : f.type} autoComplete={f.autoComplete} autoCapitalize={f.name === "email" || secret ? "none" : undefined} spellCheck={secret ? false : undefined} defaultValue={value} />
        {secret && <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? "Ocultar o que foi digitado" : "Mostrar o que foi digitado"} aria-controls={f.name} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted">{shown ? <EyeOff aria-hidden className="size-[1.1rem]" /> : <Eye aria-hidden className="size-[1.1rem]" />}</button>}
      </div>
    </div>
  );
}

export function AuthForm({ action, fields, button, sentText, notice, remember, children }: { remember?: boolean; children?: React.ReactNode;
  action: (s: AuthState, f: FormData) => Promise<AuthState>; fields: Field[]; button: string; sentText?: string; notice?: string;
}) {
  const [state, run, pending] = useActionState(action, {}), form = useRef<HTMLFormElement>(null);
  // Volta com o CPF ou e-mail guardado neste aparelho. A senha nunca é guardada aqui.
  useEffect(() => {
    if (!remember || !form.current) return;
    let saved: string | null = null;
    try { saved = localStorage.getItem(SAVED); } catch { /* sem armazenamento, o campo fica vazio */ }
    const { email, lembrar } = form.current.elements as unknown as Record<string, HTMLInputElement>;
    lembrar.checked = !!saved;
    if (saved && !email.value) email.value = saved;
  }, [remember, state]);
  const keep = () => {
    if (!remember || !form.current) return;
    const { email, lembrar } = form.current.elements as unknown as Record<string, HTMLInputElement>;
    try { if (lembrar.checked) localStorage.setItem(SAVED, email.value.trim()); else localStorage.removeItem(SAVED); } catch { /* sem armazenamento */ }
  };
  if (state.sent) return <><p role="status" className="mt-6 bg-soft p-5 text-lg">{sentText}</p>{state.email && <ResendForm email={state.email} />}</>;
  const error = state.error ?? notice;
  return (
    <><form ref={form} action={run} onSubmit={keep} className="mt-4 grid gap-3.5">
      {fields.map((f) => <AuthField key={f.name} f={f} value={f.name === "email" ? state.email : undefined} />)}
      {children}
      {remember && <div className="-my-1.5 flex items-center justify-between gap-2 text-sm max-[22rem]:text-[0.72rem]">
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5"><input type="checkbox" role="switch" name="lembrar" className="switch" />Lembrar acesso</label>
        <Link href="/recuperar-senha" className="auth-link flex min-h-11 items-center font-medium text-brand-dark">Esqueci minha senha</Link>
      </div>}
      {error && <p role="alert" className="font-medium text-red-800">{error}</p>}
      <button className="btn-main font-semibold disabled:opacity-60" disabled={pending}>{pending ? "Aguarde…" : button}</button>
    </form>
    {state.unconfirmed && !pending && state.email && <ResendForm key={state.email} email={state.email} />}</>
  );
}
