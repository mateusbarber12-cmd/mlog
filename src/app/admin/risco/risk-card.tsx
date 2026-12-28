import { ActionForm } from "@/components/action-form";
import { Card, Input, Select } from "@/components/fields";
import { day, today } from "@/lib/format";
import { riskResults, riskState, riskStates, type RiskCheck } from "@/lib/risk";
import { createClient } from "@/lib/supabase/server";
import { recordRiskCheck } from "./actions";

export async function RiskCard({ professionalId }: { professionalId: string }) {
  const db = await createClient();
  const [rule, checks] = await Promise.all([db.from("risk_settings").select("provider").single(), db.from("risk_checks").select("*").eq("professional_id", professionalId).order("created_at", { ascending: false }).limit(20)]);
  for (const x of [rule, checks]) if (x.error) throw x.error;
  const list = checks.data as RiskCheck[], now = today();
  return (
    <Card id="risco" title="Análise de risco" intro={`${riskStates[riskState(list, now)]}. Vale a consulta mais recente.`}>
      {list.length > 0 && <ul className="mb-4 divide-y divide-line">{list.map((c) => <li key={c.id} className="py-3"><p className="font-semibold">{riskResults[c.result]}</p><p className="text-sm text-muted">{c.provider}, protocolo {c.protocol}, em {day(c.checked_on)}{c.expires_on ? `, válida até ${day(c.expires_on)}` : ""}</p>{c.note && <p>{c.note}</p>}</li>)}</ul>}
      {rule.data!.provider ? <details><summary className="flex min-h-11 cursor-pointer items-center underline">Registrar consulta</summary>
        <ActionForm action={recordRiskCheck} button="Salvar consulta" resetOnOk className="mt-2 grid gap-4 sm:grid-cols-2"><input type="hidden" name="id" value={professionalId} />
          <Select name="result" label="Resultado" required empty="Escolha" options={Object.entries(riskResults).map(([value, label]) => ({ value, label }))} /><Input name="protocol" label="Número da consulta" required maxLength={80} />
          <Input name="checked" label="Data da consulta" type="date" defaultValue={now} max={now} required /><Input name="expires" label="Válida até" type="date" min={now} hint="Só para resultado adequado." />
          <Input name="note" label="Observação (opcional)" maxLength={500} hint="Só a equipe vê. Não anote antecedentes nem dívidas." /></ActionForm></details>
        : <p className="text-muted">O administrador precisa informar a gerenciadora em Risco.</p>}
    </Card>
  );
}
