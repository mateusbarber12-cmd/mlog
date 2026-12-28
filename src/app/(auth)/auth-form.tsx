"use client";
import { useActionState } from "react";
import type { AuthState } from "./actions";
import { ResendForm } from "./resend-form";

type Field = { name: string; label: string; type: string; autoComplete: string };

export function AuthForm({ action, fields, button, sentText, notice, children }: { children?: React.ReactNode;
  action: (s: AuthState, f: FormData) => Promise<AuthState>; fields: Field[]; button: string; sentText?: string; notice?: string;
}) {
  const [state, run, pending] = useActionState(action, {});
  if (state.sent) return <><p role="status" className="mt-6 bg-soft p-5 text-lg">{sentText}</p>{state.email && <ResendForm email={state.email} />}</>;
  const error = state.error ?? notice;
  return (
    <><form action={run} className="mt-6 grid gap-5">
      {fields.map((f) => (
        <div key={f.name}>
          <label htmlFor={f.name} className="label">{f.label}</label>
          <input id={f.name} required className="field" name={f.name} type={f.type} autoComplete={f.autoComplete} autoCapitalize={f.name === "email" ? "none" : undefined} defaultValue={f.name === "email" ? state.email : undefined} />
        </div>
      ))}
      {children}
      {error && <p role="alert" className="font-medium text-red-800">{error}</p>}
      <button className="btn-main min-h-14 text-xl font-semibold disabled:opacity-60" disabled={pending}>{pending ? "Aguarde…" : button}</button>
    </form>
    {state.unconfirmed && !pending && state.email && <ResendForm key={state.email} email={state.email} />}</>
  );
}
