"use client";
import { startTransition, useActionState, useEffect, useRef } from "react";
import { money, percent } from "@/lib/format";
import type { FormState } from "@/lib/parse";

type Props = { /** Aparência do botão principal. */ tone?: "btn-dark" | "btn-main" | "btn-line"; action: (s: FormState, f: FormData) => Promise<FormState>; button: string; children: React.ReactNode; className?: string; resetOnOk?: boolean; /** Segundo botão: envia intent=preview. */ preview?: string };

/** Mantém o que foi digitado quando há erro e avisa o resultado. */
export function ActionForm({ action, button, children, className = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3", resetOnOk, preview, tone = "btn-dark" }: Props) {
  const [state, run, pending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok && resetOnOk) ref.current?.reset(); }, [state, resetOnOk]);
  const q = state.quote;
  return (
    <form ref={ref} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter); startTransition(() => run(f)); }}>
      <div className={className}>{children}</div>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        {preview && <button name="intent" value="preview" formNoValidate className="btn-line disabled:opacity-60" disabled={pending}>{preview}</button>}
        <button className={`${tone} disabled:opacity-60`} disabled={pending}>{pending ? "Aguarde…" : button}</button>
        <p role="status" className="font-medium">{!pending && state.ok}</p>
        {!pending && state.error && <p role="alert" className="font-medium text-red-800">{state.error}</p>}
      </div>
      {q && !pending && (
        <dl className="mt-5 max-w-md" aria-label="Resultado da simulação">
          <Row label="Valor do profissional" value={money(q.contracted_cents)} />
          <Row label={q.fee_rule ? `Taxa MLOG (regra de ${percent(q.fee_rule.percent_bp)})` : "Taxa MLOG"} value={money(q.fee_cents)} />
          <Row label="Total para a empresa" value={money(q.total_cents)} strong />
          {q.below_minimum && <p className="mt-2 font-medium text-red-800">Abaixo do valor mínimo de {money(q.minimum_cents!)}. A publicação será recusada.</p>}
          {q.floors?.map((f, i) => { const name = q.floors!.length > 1 ? `Piso da ANTT, carga ${i + 1}` : "Piso mínimo da ANTT"; return f.cents === null ? <p key={i} className="mt-2 font-medium text-red-800">{name}: a tabela ainda não foi cadastrada. Fale com a Mlog.</p> : <div key={i}><Row label={name} value={money(f.cents)} />{f.below && <p className="font-medium text-red-800">O valor está abaixo do piso. A publicação será recusada.</p>}</div>; })}
        </dl>
      )}
    </form>
  );
}
function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <div className={`flex justify-between gap-4 py-2 ${strong ? "border-t-2 border-ink text-xl font-semibold" : ""}`}><dt>{label}</dt><dd className="tabular-nums">{value}</dd></div>;
}
