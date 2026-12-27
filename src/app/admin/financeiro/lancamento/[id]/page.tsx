import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { Card, Input } from "@/components/fields";
import { Facts } from "@/components/registration";
import { kindNames } from "@/components/statement";
import { requireStaff } from "@/lib/auth";
import { dateTime, day, money } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { reverse } from "../../actions";

const accounts: Record<string, string> = { mlog_bank: "Saldo no parceiro financeiro", mlog_fee_revenue: "Receita da MLOG", company_credit: "Crédito da empresa", company_reserved: "Reserva da empresa", company_refunding: "Reembolso da empresa", professional_held: "Retido do profissional", professional_payable: "Liberado ao profissional", professional_blocked: "Bloqueado do profissional" };
type Entry = { id: number; direction: "debit" | "credit"; amount_cents: number; ledger_accounts: { kind: string; companies: { trade_name: string | null; legal_name: string } | null; professionals: { full_name: string } | null } };
const avulso = ["deposit", "company_refund", "block", "unblock", "payout"];

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("admin", "finance");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await createClient();
  const [tx, entries, payment, undone] = await Promise.all([
    db.from("ledger_transactions").select("*, services!ledger_transactions_service_id_fkey(code)").eq("id", id).maybeSingle(),
    db.from("ledger_entries").select("id, direction, amount_cents, ledger_accounts(kind, companies(trade_name, legal_name), professionals(full_name))").eq("transaction_id", id).order("id"),
    db.from("payments").select("paid_on, reference").eq("transaction_id", id).maybeSingle(),
    db.from("ledger_transactions").select("id, seq").eq("reverses_id", id).maybeSingle(),
  ]);
  for (const x of [tx, entries, payment, undone]) if (x.error) throw x.error;
  if (!tx.data) notFound();
  const t = tx.data;
  const [author, origin] = await Promise.all([
    t.created_by ? db.from("profiles").select("full_name").eq("id", t.created_by).maybeSingle() : { data: null },
    t.reverses_id ? db.from("ledger_transactions").select("id, seq").eq("id", t.reverses_id).single() : { data: null },
  ]);
  const rows = entries.data as unknown as Entry[];
  return (
    <div className="max-w-4xl">
      <h1 className="text-3xl">Lançamento nº {t.seq}</h1>
      {undone.data && <p className="mt-3 bg-white p-4 text-lg">Estornado pelo <Link className="underline" href={`/admin/financeiro/lancamento/${undone.data.id}`}>lançamento nº {undone.data.seq}</Link>.</p>}
      {origin.data && <p className="mt-3 bg-white p-4 text-lg">Estorna o <Link className="underline" href={`/admin/financeiro/lancamento/${origin.data.id}`}>lançamento nº {origin.data.seq}</Link>.</p>}
      <Card title={kindNames[t.kind]}>
        <Facts items={[["Descrição", t.description], ["Registrado em", dateTime(t.created_at)], ["Registrado por", author.data?.full_name || "Sistema"],
          ...(payment.data ? [["Data no banco", day(payment.data.paid_on)], ["Comprovante", payment.data.reference]] as [string, string][] : []), ...(t.services ? [["Serviço", t.services.code]] as [string, string][] : [])]} />
      </Card>
      <Card title="Contas movimentadas" intro="Débitos e créditos somam sempre o mesmo valor.">
        <table className="w-full"><thead><tr className="border-b-2 border-ink text-left"><th className="py-2">Conta</th><th className="text-right">Débito</th><th className="text-right">Crédito</th></tr></thead>
          <tbody className="divide-y divide-line">{rows.map((e) => { const a = e.ledger_accounts, who = a.companies?.trade_name || a.companies?.legal_name || a.professionals?.full_name; return (
            <tr key={e.id}><td className="py-3">{accounts[a.kind]}{who && <span className="block text-sm text-muted">{who}</span>}</td>{(["debit", "credit"] as const).map((d) => <td key={d} className="whitespace-nowrap pl-3 text-right tabular-nums">{e.direction === d ? money(e.amount_cents) : ""}</td>)}</tr>); })}</tbody></table>
      </Card>
      {avulso.includes(t.kind) && !undone.data && <Card title="Estornar" intro="O lançamento original continua no extrato. O estorno cria outro, com os valores invertidos.">
        <details><summary className="flex min-h-11 cursor-pointer items-center underline">Estornar este lançamento</summary><ActionForm action={reverse} button="Confirmar estorno" className="grid max-w-md gap-3"><input type="hidden" name="id" value={id} /><Input name="reason" label="Motivo (aparece no extrato)" required minLength={5} maxLength={200} /></ActionForm></details></Card>}
    </div>
  );
}
