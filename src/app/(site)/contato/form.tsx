"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { sendContact, type ContactState } from "./actions";

const kinds = [["company", "Empresa"], ["driver", "Motorista"], ["helper", "Ajudante"], ["candidate", "Procuro vaga de emprego"], ["other", "Outro assunto"]] as const;

export function ContactForm({ initialKind }: { initialKind: string }) {
  const [state, action, pending] = useActionState<ContactState, FormData>(sendContact, {});
  const [kind, setKind] = useState(initialKind);
  if (state.ok)
    return (
      <div role="status" className="rounded-3xl bg-peach p-8">
        <h2 className="text-3xl">{kind === "candidate" ? "Você está no banco de talentos" : "Recebemos seu contato"}</h2>
        <p className="mt-3 text-lg">{kind === "candidate" ? "Quando surgir uma vaga na sua função e cidade, a Mlog pode chamar você pelo telefone ou e-mail informado." : "A equipe da MLOG vai responder pelo telefone ou e-mail informado."}</p>
        <Link href="/" className="btn-dark mt-6">Voltar ao início</Link>
      </div>
    );
  const field = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} name={name} className="field" defaultValue={state.values?.[name]} aria-invalid={!!state.fields?.[name]}
        aria-describedby={state.fields?.[name] ? `${name}-erro` : undefined} {...props} />
      <FieldError name={name} errors={state.fields?.[name]} />
    </div>
  );
  return (
    <form action={action} noValidate className="grid gap-5">
      <fieldset>
        <legend className="label">Você é</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {kinds.map(([value, label]) => (
            <label key={value} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-[#8a8f94] px-4 has-checked:border-ink has-checked:bg-peach has-checked:font-semibold">
              <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} className="size-5 accent-brand-dark" />{label}
            </label>
          ))}
        </div>
        <FieldError name="kind" errors={state.fields?.kind} />
      </fieldset>
      {field("name", "Nome", { autoComplete: "name" })}
      {kind === "company" && field("company", "Empresa", { autoComplete: "organization" })}
      <div className="grid gap-5 sm:grid-cols-2">
        {field("phone", "Telefone com DDD", { type: "tel", autoComplete: "tel-national", inputMode: "tel" })}
        {field("email", "E-mail", { type: "email", autoComplete: "email" })}
      </div>
      {kind === "candidate" && <p className="text-muted">Funções da terceirização: auxiliar de depósito, operador de empilhadeira, conferente, controlador de acesso, serviços gerais e motorista. Não precisa de MEI. O cadastro é gratuito e não garante vaga.</p>}
      {field("city", kind === "candidate" ? "Cidade onde mora" : "Cidade (opcional)", { autoComplete: "address-level2" })}
      <div>
        <label className="label" htmlFor="message">{kind === "candidate" ? "Qual função você faz? Conte sua experiência" : "Mensagem (opcional)"}</label>
        <textarea id="message" name="message" rows={4} className="field" defaultValue={state.values?.message} />
        <FieldError name="message" errors={state.fields?.message} />
      </div>
      <div hidden><label>Não preencha<input name="site" tabIndex={-1} autoComplete="off" /></label></div>
      {state.error && <p role="alert" className="border-2 border-red-800 p-3 font-medium text-red-800">{state.error}</p>}
      <p className="text-muted">{kind === "candidate" ? "Usamos esses dados só para falar com você sobre vagas." : "Usamos esses dados só para responder ao seu contato."} Veja o <Link href="/privacidade" className="underline">aviso de privacidade</Link>.</p>
      <button className="btn-main disabled:opacity-60" disabled={pending}>{pending ? "Enviando…" : "Enviar contato"}</button>
    </form>
  );
}

function FieldError({ name, errors }: { name: string; errors?: string[] }) {
  return errors?.length ? <p id={`${name}-erro`} role="alert" className="mt-1 font-medium text-red-800">{errors[0]}</p> : null;
}
