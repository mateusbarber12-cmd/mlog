import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Card, Input } from "@/components/fields";
import { requireStaff } from "@/lib/auth";
import { day, today } from "@/lib/format";
import { riskState, riskStates, type RiskCheck } from "@/lib/risk";
import { createClient } from "@/lib/supabase/server";
import { saveRiskSettings } from "./actions";

const kindNames = { driver: "Motorista", helper: "Ajudante", carrier: "Agregado com veículo próprio" };
type Row = { id: string; full_name: string; status: string; kinds: string[]; risk_checks: RiskCheck[] };

/** Gerenciadora de risco: quem precisa de consulta e a regra que libera o trabalho. */
export default async function Page() {
  const { roles } = await requireStaff("admin", "operations");
  const db = await createClient();
  const [rule, people] = await Promise.all([db.from("risk_settings").select("provider, required_kinds").single(),
    db.from("professionals").select("id, full_name, status, kinds, risk_checks(id, result, expires_on, checked_on, created_at)").in("status", ["pending", "approved"]).eq("is_test", false).order("full_name").limit(1000)]);
  for (const x of [rule, people]) if (x.error) throw x.error;
  const needed = rule.data!.required_kinds as string[], now = today(), on = needed.length > 0;
  const rows = (people.data as unknown as Row[]).filter((p) => !on || p.kinds.some((k) => needed.includes(k))).map((p) => ({ ...p, state: riskState(p.risk_checks, now) }));
  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-3xl">Gerenciadora de risco</h1>
      <p className="mt-2 max-w-3xl text-muted">A consulta é feita no sistema da gerenciadora. Aqui você registra o resultado, e a plataforma controla a validade.</p>
      <Card title="Regra em uso" intro={on ? `Obrigatória para ${needed.map((k) => kindNames[k as keyof typeof kindNames].toLowerCase()).join(", ")}. Sem consulta em dia, a pessoa não é aprovada, não vê ofertas e não pode ser escolhida.` : "Desligada. Ninguém é bloqueado por falta de consulta."}>
        {roles.includes("admin") ? (
          <ActionForm key={`${rule.data!.provider}${needed}`} action={saveRiskSettings} button="Salvar regra" className="grid max-w-xl gap-4">
            <Input name="provider" label="Gerenciadora contratada" defaultValue={rule.data!.provider ?? ""} maxLength={120} hint="Preencha depois de fechar o contrato com ela." />
            <fieldset><legend className="label">Exigir consulta em dia de</legend>
              {Object.entries(kindNames).map(([k, name]) => <label key={k} className="flex min-h-11 items-center gap-3"><input type="checkbox" name="kinds" value={k} defaultChecked={needed.includes(k)} className="size-5 accent-brand-dark" />{name}</label>)}</fieldset>
            <p className="text-sm text-muted">Antes de ligar, consulte quem já está aprovado. Quem estiver sem consulta para de receber ofertas na hora.</p>
          </ActionForm>
        ) : <p>Gerenciadora: {rule.data!.provider ?? "não informada"}. Só o administrador muda a regra.</p>}
      </Card>
      {(["attention", "expired", "missing", "ok"] as const).map((s) => { const list = rows.filter((r) => r.state === s); return list.length > 0 && (
        <Card key={s} title={`${riskStates[s]} (${list.length})`}><ul className="divide-y divide-line">{list.map((p) => { const until = s === "ok" ? [...p.risk_checks].sort((a, b) => b.created_at.localeCompare(a.created_at))[0].expires_on : null;
          return <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4"><Link href={`/admin/profissionais/${p.id}#risco`} className="flex min-h-12 items-center font-semibold underline">{p.full_name}</Link><span className="text-sm text-muted">{until ? `Válida até ${day(until)}` : p.status === "pending" ? "Cadastro em análise" : "Cadastro aprovado"}</span></li>; })}</ul></Card>); })}
      {rows.length === 0 && <Card title="Profissionais"><p className="text-muted">Nenhum profissional para consultar.</p></Card>}
      <Card title="Cuidados com a consulta">
        <ul className="list-disc space-y-1 pl-5"><li>Avise a pessoa antes e envie só os dados necessários.</li><li>Dívida ou nome negativado não é motivo para recusar.</li><li>Resultado ruim não reprova sozinho: ouça a pessoa e confira se há erro.</li><li>Não anote aqui detalhes de processos ou de antecedentes.</li></ul>
      </Card>
    </div>
  );
}
