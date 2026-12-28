import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Input } from "@/components/fields";
import { Reveal, Simulator, Tag } from "@/components/wallet";
import { requireStaff } from "@/lib/auth";
import { dateTime, money, today } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { revealCompanyAccount, reviewCompanyAccount, reviewRefund, settleRefund } from "@/lib/wallet-actions";
import { refundStatus, type CompanyAccount, type Operation, type Refund } from "@/lib/wallet";

type Row = Refund & { companies: { legal_name: string; trade_name: string | null; is_test: boolean }; company_accounts: CompanyAccount | null; partner_operations: Operation | null };
const open = ["requested", "under_review", "approved", "processing"];

export default async function Page({ searchParams }: { searchParams: Promise<{ situacao?: string }> }) {
  const { roles } = await requireStaff("admin", "finance");
  const all = (await searchParams).situacao === "todos";
  let q = (await createClient()).from("refund_requests").select("*, refund_history(status, note, changed_at), companies(legal_name, trade_name, is_test), company_accounts(id, company_id, holder_name, pix_type, masked, status, review_note), partner_operations(id, code, kind, environment, status, provider, last_error)").order("created_at", { ascending: !all }).order("id", { referencedTable: "refund_history" }).limit(100);
  if (!all) q = q.in("status", open);
  const { data, error } = await q;
  if (error) throw error;
  const rows = data as unknown as Row[];
  const step = (r: Row, action: string, button: string) => <ActionForm action={reviewRefund} button={button} className="hidden"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="action" value={action} /></ActionForm>;
  return (
    <>
      <h1 className="text-3xl">Reembolsos</h1>
      <p className="mt-2 max-w-3xl text-lg">O valor já saiu do saldo disponível da empresa. Confira a conta de destino antes de aprovar. Se o depósito já tem nota fiscal, veja com o contador como ajustar a nota.</p>
      <nav aria-label="Situação" className="mt-4 flex gap-1">{[["", "Em aberto"], ["todos", "Todos"]].map(([v, l]) => <Link key={v} href={v ? `?situacao=${v}` : "/admin/financeiro/reembolsos"} aria-current={(v === "todos") === all ? "page" : undefined} className="flex min-h-11 items-center rounded-md px-4 font-medium aria-[current=page]:bg-[#0c2a46] aria-[current=page]:text-white">{l}</Link>)}</nav>
      {rows.length === 0 && <p className="mt-4 bg-white p-10 text-center text-muted">Nenhum pedido {all ? "ainda" : "em aberto"}.</p>}
      <ul className="mt-4 grid gap-4">{rows.map((r) => { const a = r.company_accounts, o = r.partner_operations; return (
        <li key={r.id} className="bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-2xl"><Link className="underline underline-offset-4" href={`/admin/financeiro/empresa/${r.company_id}`}>{r.companies.trade_name || r.companies.legal_name}</Link>: {money(r.amount_cents)}</h2><p className="mt-1 text-muted">Pedido nº {r.code}, de {dateTime(r.created_at)}{r.companies.is_test && ". Conta de teste"}</p></div><Tag of={refundStatus[r.status]} /></div>
          <p className="mt-3">Destino: {r.destination}{a && `. ${a.status === "approved" ? "Conta conferida." : a.status === "rejected" ? "Conta recusada." : "Conta ainda não conferida."}`}</p>
          {a && roles.includes("finance") && open.includes(r.status) && <ActionForm action={revealCompanyAccount} button="Ver chave Pix" tone="btn-line" className="hidden"><input type="hidden" name="id" value={a.id} /></ActionForm>}
          {a?.status === "pending" && <div className="mt-3 flex flex-wrap gap-x-6"><ActionForm action={reviewCompanyAccount} button="Aprovar conta de destino" className="hidden"><input type="hidden" name="id" value={a.id} /><input type="hidden" name="approve" value="true" /></ActionForm>
            <Reveal label="Recusar conta"><ActionForm action={reviewCompanyAccount} button="Confirmar recusa" tone="btn-line" className="max-w-md"><input type="hidden" name="id" value={a.id} /><Input id={`c-${r.id}`} name="note" label="Motivo, visível para a empresa" required minLength={5} maxLength={500} /></ActionForm></Reveal></div>}
          <div className="mt-3 flex flex-wrap gap-x-4">{r.status === "requested" && step(r, "review", "Começar análise")}{(r.status === "requested" || r.status === "under_review") && a?.status === "approved" && step(r, "approve", "Aprovar reembolso")}{r.status === "approved" && step(r, "process", "Enviar para pagamento")}</div>
          {o?.last_error && <p className="mt-2 font-medium text-red-800">{o.last_error} Tente de novo em <Link className="underline" href="/admin/financeiro/parceiro">Parceiro</Link>.</p>}
          {o && <Simulator op={o} staff />}
          {r.status === "processing" && !o && <ActionForm action={settleRefund} button="Registrar reembolso pago"><input type="hidden" name="id" value={r.id} /><Input id={`d-${r.id}`} name="paid_on" label="Data do Pix" type="date" max={today()} defaultValue={today()} required /><Input id={`r-${r.id}`} name="reference" label="Identificação do comprovante" required minLength={3} maxLength={120} /></ActionForm>}
          {["requested", "under_review", "approved"].includes(r.status) && <Reveal label="Recusar pedido"><ActionForm action={reviewRefund} button="Confirmar recusa" tone="btn-line" className="max-w-md"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="action" value="decline" /><Input id={`m-${r.id}`} name="note" label="Motivo, visível para a empresa" required minLength={5} maxLength={500} /></ActionForm></Reveal>}
          <Reveal label="Histórico"><ol className="grid gap-1">{r.refund_history.map((h, i) => <li key={i}><strong>{refundStatus[h.status][0]}</strong>, {dateTime(h.changed_at)}{h.note && `. ${h.note}`}</li>)}</ol></Reveal>
        </li>); })}</ul>
    </>
  );
}
