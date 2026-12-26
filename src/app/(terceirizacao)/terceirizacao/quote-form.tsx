"use client";
import Link from "next/link";
import { startTransition, useActionState } from "react";
import { sendQuote, type QuoteState } from "./actions";

type Props = { services: string[]; schedules: string[]; starts: string[] };
export function QuoteForm({ services, schedules, starts }: Props) {
  const [state, action, pending] = useActionState<QuoteState, FormData>(sendQuote, {});
  if (state.ok)
    return (
      <div role="status" className="rounded-3xl bg-peach p-8">
        <h3 className="text-2xl!">Recebemos seu pedido de cotação</h3>
        <p className="mt-3 text-lg">A equipe da Mlog vai falar com você pelo telefone ou e-mail informado para entender a operação e montar a proposta.</p>
      </div>
    );
  const err = (n: string) => state.fields?.[n]?.[0];
  const a11y = (n: string) => ({ id: n, name: n, "aria-invalid": !!err(n), "aria-describedby": err(n) ? `${n}-erro` : undefined });
  const field = (n: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div><label className="label" htmlFor={n}>{label}</label><input className="field" {...a11y(n)} {...props} /><Err n={n} text={err(n)} /></div>
  );
  const select = (n: string, label: string, options: string[]) => (
    <div><label className="label" htmlFor={n}>{label}</label>
      <select className="field" defaultValue="" {...a11y(n)}><option value="" disabled>Escolha</option>{options.map((o) => <option key={o}>{o}</option>)}</select><Err n={n} text={err(n)} /></div>
  );
  return (
    // O envio por aqui mantém o que foi digitado quando algum campo precisa de correção.
    <form action={action} noValidate className="grid gap-5" onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => action(data)); }}>
      <fieldset aria-describedby={err("services") ? "services-erro" : undefined}>
        <legend className="label">O que você quer terceirizar?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {services.map((s) => (
            <label key={s} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-[#8a8f94] bg-white px-4 py-2 has-checked:border-ink has-checked:bg-peach">
              <input type="checkbox" name="services" value={s} className="size-5 shrink-0 accent-brand-dark" />{s}
            </label>
          ))}
        </div>
        <Err n="services" text={err("services")} />
      </fieldset>
      <div className="grid gap-5 sm:grid-cols-3">
        {field("people", "Quantas pessoas?", { inputMode: "numeric", maxLength: 4 })}
        {select("schedule", "Escala", schedules)}
        {select("start", "Quando começar?", starts)}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {field("company", "Empresa", { autoComplete: "organization" })}
        {field("city", "Cidade do serviço", { autoComplete: "address-level2" })}
        {field("name", "Seu nome", { autoComplete: "name" })}
        {field("phone", "Telefone com DDD", { type: "tel", autoComplete: "tel-national", inputMode: "tel" })}
      </div>
      {field("email", "E-mail", { type: "email", autoComplete: "email" })}
      <div><label className="label" htmlFor="message">Conte mais sobre a operação (opcional)</label><textarea rows={4} className="field" {...a11y("message")} /><Err n="message" text={err("message")} /></div>
      <div hidden><label>Não preencha<input name="site" tabIndex={-1} autoComplete="off" /></label></div>
      {state.error && <p role="alert" className="rounded-xl border-2 border-red-800 bg-white p-3 font-medium text-red-800">{state.error}</p>}
      <p className="text-sm text-muted">Usamos esses dados só para responder ao seu pedido. Veja o <Link href="/privacidade" className="underline">aviso de privacidade</Link>.</p>
      <button className="btn-main disabled:opacity-60" disabled={pending}>{pending ? "Enviando…" : "Pedir cotação"}</button>
    </form>
  );
}
function Err({ n, text }: { n: string; text?: string }) {
  return text ? <p id={`${n}-erro`} className="mt-1 font-medium text-red-800">{text}</p> : null;
}
