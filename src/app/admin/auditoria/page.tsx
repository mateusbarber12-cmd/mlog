import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { dateTime, period } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

type Entry = { id: number; at: string; action: string; table: string; record: string | null; actor: string | null; changes: Record<string, [unknown, unknown]> | null };
const tables: Record<string, string> = { profiles: "Perfil de acesso", contract_versions: "Texto do contrato", contract_settings: "Dados da Mlog no contrato", contract_acceptances: "Aceite do contrato", credit_requests: "Pedido de crédito", staff_roles: "Papel na equipe", accounts: "Conta e dados pessoais", two_steps: "Duas etapas do login", companies: "Empresa", company_members: "Acesso da empresa", company_contracts: "Contrato", professionals: "Profissional", professional_documents: "Documento do profissional", client_invoices: "Nota da Mlog para a empresa", service_invoices: "Nota fiscal do prestador", risk_checks: "Consulta de risco", risk_settings: "Regra da gerenciadora de risco", documents: "Documento", payment_accounts: "Conta para recebimento", vehicles: "Veículo", vehicle_documents: "Documento do veículo", service_modalities: "Modalidade", vehicle_types: "Tipo de veículo", document_types: "Tipo de documento", regions: "Cidade", minimum_rates: "Valor mínimo", antt_rates: "Piso da ANTT", service_proposals: "Proposta de valor", service_financials: "Preço do serviço", fee_rules: "Regra de taxa", commercial_rules: "Condição comercial", services: "Serviço", service_occurrences: "Ocorrência", occurrence_files: "Arquivo da ocorrência", payments: "Pagamento", payment_settings: "Parceiro financeiro", company_accounts: "Conta de reembolso", refund_requests: "Reembolso", service_disputes: "Contestação", partner_operations: "Operação do parceiro", partner_events: "Aviso do parceiro", balance_checks: "Conferência de saldo", reconciliation_items: "Linha do banco" };
const actions: Record<string, string> = { insert: "Criou", update: "Alterou", delete: "Apagou", view: "Abriu", reset: "Refez", erase: "Excluiu" };
const show = (v: unknown) => (v === null || v === undefined ? "vazio" : typeof v === "object" ? JSON.stringify(v) : String(v)).slice(0, 120);

export default async function Page({ searchParams }: { searchParams: Promise<{ tipo?: string; de?: string; ate?: string; pagina?: string }> }) {
  await requireStaff("admin");
  const q = await searchParams, { from, to } = period(q, 30), table = q.tipo && q.tipo in tables ? q.tipo : "";
  const page = Math.min(10000, Math.max(1, Math.trunc(Number(q.pagina)) || 1));
  const { data, error } = await (await createClient()).rpc("list_audit", { p_table: table || null, p_from: from, p_to: to, p_page: page });
  if (error) throw error;
  const rows = data as Entry[], link = (n: number) => `?${new URLSearchParams({ tipo: table, de: from, ate: to, pagina: String(n) })}`;
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-3xl">Auditoria</h1>
      <p className="mt-2">Registro de quem criou, alterou ou abriu dados sensíveis. Não pode ser editado.</p>
      <form className="mt-4 flex flex-wrap items-end gap-3">
        <div><label className="label" htmlFor="tipo">Assunto</label><select id="tipo" name="tipo" defaultValue={table} className="field"><option value="">Todos</option>{Object.entries(tables).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div><label className="label" htmlFor="de">De</label><input id="de" name="de" type="date" defaultValue={from} className="field" /></div>
        <div><label className="label" htmlFor="ate">Até</label><input id="ate" name="ate" type="date" defaultValue={to} className="field" /></div>
        <button className="btn-line">Filtrar</button>
      </form>
      {rows.length === 0 && <p className="mt-4 bg-white p-10 text-center text-muted">Nenhum registro neste período.</p>}
      <ul className="mt-4 divide-y divide-line bg-white">{rows.slice(0, 50).map((r) => (
        <li key={r.id} className="px-5 py-4"><p><strong>{actions[r.action] ?? r.action}: {tables[r.table] ?? r.table}</strong>{r.record && <span className="break-all text-sm text-muted"> {r.record}</span>}</p>
          <p className="text-sm text-muted">{r.actor ?? "Sistema"}, {dateTime(r.at)}</p>
          {r.changes && <details><summary className="flex min-h-11 cursor-pointer items-center underline">Ver o que mudou</summary><ul className="text-sm">{Object.entries(r.changes).map(([k, [a, b]]) => <li key={k} className="break-words py-1"><code>{k}</code>: de “{show(a)}” para “{show(b)}”</li>)}</ul></details>}</li>))}</ul>
      <div className="mt-5 flex justify-between">{page > 1 ? <Link className="btn-line" href={link(page - 1)}>Mais recentes</Link> : <span />}{rows.length > 50 && <Link className="btn-line" href={link(page + 1)}>Mais antigos</Link>}</div>
    </div>
  );
}
