import { ActionForm } from "@/components/action-form";
import { AddCredit, CopyButton } from "@/components/credit-form";
import { Blocked, loadWallet, PixCharge, Simulator, SlipCharge, WalletHead } from "@/components/wallet";
import { creditStatus, type CreditRequest } from "@/lib/credit";
import { dateTime, day, money, today } from "@/lib/format";
import { cancelCredit } from "@/lib/panel-actions";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../../access";
import type { Operation } from "@/lib/wallet";

const plus = (iso: string, days: number) => new Date(Date.parse(iso) + days * 864e5).toISOString().slice(0, 10);

export default async function Page({ searchParams }: { searchParams: Promise<{ adicionar?: string }> }) {
  const { companyId } = await requireMember("company"), db = await createClient();
  const [w, company, list, query, bills, slip] = await Promise.all([loadWallet(companyId!), db.from("companies").select("status").eq("id", companyId!).single(),
    db.from("credit_requests").select("*, partner_operations(id, code, kind, environment, status, provider, pix_code, slip_code, slip_url, last_error)").eq("company_id", companyId!).order("created_at", { ascending: false }).limit(50), searchParams,
    db.from("client_invoices").select("id, number, amount_cents, created_at").eq("company_id", companyId!).is("replaced_at", null).order("created_at", { ascending: false }).limit(100), db.rpc("accepts_boleto")]);
  for (const x of [company, list, bills, slip]) if (x.error) throw x.error;
  const rows = list.data as (CreditRequest & { partner_operations: Operation | null })[], now = today();
  return (
    <>
      <WalletHead w={w} action={company.data!.status === "approved" && w.mode !== "blocked" ? <AddCredit min={now} max={plus(now, 30)} initial={plus(now, 1)} start={query.adicionar === "1"} test={w.test} pix={w.mode === "live"} boleto={!!slip.data} /> : <></>} />
      {w.mode === "blocked" && <Blocked />}
      <h2 className="mt-9">Depósitos</h2>
      {rows.length === 0 && <p className="mt-3 bg-white p-8 text-center text-muted">Nenhum depósito ainda.</p>}
      <ul className="mt-3 grid gap-3">
        {rows.map((r) => (
          <li key={r.id} className="bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-xl tabular-nums">{money(r.amount_cents)}</h3><p className="mt-1 text-muted">Pedido nº {r.code}, feito em {dateTime(r.created_at)}. {r.method === "boleto" ? "Boleto, vence em" : "Previsto para"} {day(r.due_on)}.</p></div>
              <span className={`rounded-full px-3 py-1 text-sm font-semibold ${creditStatus[r.status][1]}`}>{creditStatus[r.status][0]}</span></div>
            {r.status === "waiting_payment" && r.instructions && <div className="mt-4 rounded-2xl bg-[#eef4f9] p-5"><p className="font-semibold">Como pagar</p><p className="mt-2 whitespace-pre-wrap break-words">{r.instructions}</p><div className="mt-4 flex flex-wrap items-center gap-4"><CopyButton text={r.instructions} /><p className="text-sm text-muted">Antes de pagar, confira se o recebedor é o parceiro financeiro da Mlog.</p></div></div>}
            {r.partner_operations && <Simulator op={r.partner_operations} />}
            {r.partner_operations && r.status === "waiting_payment" && (r.method === "boleto" ? <SlipCharge op={r.partner_operations} due={r.due_on} /> : <PixCharge op={r.partner_operations} />)}
            {r.cancel_reason && <p className="mt-3">Motivo: {r.cancel_reason}</p>}
            {(r.status === "open" || r.status === "waiting_payment") && <details className="mt-3"><summary className="flex min-h-11 cursor-pointer items-center text-muted underline underline-offset-4">Cancelar pedido</summary><ActionForm action={cancelCredit} button="Confirmar cancelamento" tone="btn-line" className="hidden"><input type="hidden" name="id" value={r.id} /></ActionForm></details>}
          </li>
        ))}
      </ul>
      <h2 id="notas" className="mt-9 scroll-mt-24">Notas fiscais da Mlog</h2>
      {bills.data!.length === 0 ? <p className="mt-3 bg-white p-8 text-center text-muted">A nota de cada depósito aparece aqui depois que o valor for confirmado.</p> : (
        <ul className="mt-3 grid gap-3">{bills.data!.map((n) => <li key={n.id} className="flex flex-wrap items-center justify-between gap-3 bg-white p-5"><div><h3 className="text-xl tabular-nums">{money(n.amount_cents)}</h3><p className="text-muted">Nota {n.number}, de {dateTime(n.created_at)}</p></div><a href={`/documentos/${n.id}`} target="_blank" className="btn-line">Baixar nota</a></li>)}</ul>)}
    </>
  );
}
