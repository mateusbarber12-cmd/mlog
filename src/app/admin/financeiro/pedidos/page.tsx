import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Input } from "@/components/fields";
import { Simulator } from "@/components/wallet";
import type { Operation } from "@/lib/wallet";
import { creditStatus, type CreditRequest } from "@/lib/credit";
import { dateTime, day, money, today } from "@/lib/format";
import { cancelCredit, sendInstructions, settleCredit } from "@/lib/panel-actions";
import { createClient } from "@/lib/supabase/server";

type Row = CreditRequest & { partner_operations: Operation | null; companies: { legal_name: string; trade_name: string | null } };

export default async function Page({ searchParams }: { searchParams: Promise<{ situacao?: string }> }) {
  const all = (await searchParams).situacao === "todos";
  const db = await createClient();
  let q = db.from("credit_requests").select("*, companies(legal_name, trade_name), partner_operations(id, code, kind, environment, status, provider)").order("created_at", { ascending: !all }).limit(100);
  if (!all) q = q.in("status", ["open", "waiting_payment"]);
  // O último texto enviado já vem preenchido, para a equipe só conferir.
  const [{ data, error }, last] = await Promise.all([q, db.from("credit_requests").select("instructions").not("instructions", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle()]);
  if (error) throw error;
  if (last.error) throw last.error;
  const rows = data as unknown as Row[];
  return (
    <>
      <h1 className="text-3xl">Pedidos de depósito</h1>
      <p className="mt-2 text-lg">Envie os dados de pagamento do parceiro financeiro e confirme só depois que ele receber o depósito. Não receba em conta comum da Mlog.</p>
      <nav aria-label="Situação" className="mt-4 flex gap-1">{[["", "Em aberto"], ["todos", "Todos"]].map(([v, l]) => <Link key={v} href={v ? `?situacao=${v}` : "/admin/financeiro/pedidos"} aria-current={(v === "todos") === all ? "page" : undefined} className="flex min-h-11 items-center rounded-md px-4 font-medium aria-[current=page]:bg-[#0c2a46] aria-[current=page]:text-white">{l}</Link>)}</nav>
      {rows.length === 0 && <p className="mt-4 bg-white p-10 text-center text-muted">Nenhum pedido {all ? "ainda" : "em aberto"}.</p>}
      <ul className="mt-4 grid gap-4">
        {rows.map((r) => (
          <li key={r.id} className="bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-2xl"><Link className="underline underline-offset-4" href={`/admin/financeiro/empresa/${r.company_id}`}>{r.companies.trade_name || r.companies.legal_name}</Link>: {money(r.amount_cents)}</h2><p className="mt-1 text-muted">Pedido nº {r.code}, de {dateTime(r.created_at)}. Previsto para {day(r.due_on)}{r.method === "boleto" ? " (boleto)" : ""}.</p></div>
              <span className={`rounded px-2 py-0.5 text-sm font-semibold ${creditStatus[r.status][1]}`}>{creditStatus[r.status][0]}</span></div>
            {r.cancel_reason && <p className="mt-3">Motivo: {r.cancel_reason}</p>}
            {r.partner_operations && <Simulator op={r.partner_operations} staff />}
            {!r.partner_operations && (r.status === "open" || r.status === "waiting_payment") && <>
              {r.instructions && <p className="mt-4 whitespace-pre-wrap break-words bg-soft p-4">{r.instructions}</p>}
              <details open={r.status === "open"} className="mt-3"><summary className="flex min-h-11 cursor-pointer items-center underline">{r.instructions ? "Corrigir dados de pagamento" : "Enviar dados de pagamento"}</summary>
                <ActionForm action={sendInstructions} button="Enviar para a empresa" className="max-w-2xl"><input type="hidden" name="id" value={r.id} /><label className="label" htmlFor={`t-${r.id}`}>Pix, conta ou linha do boleto</label>{!r.instructions && last.data && <p className="mb-2 text-sm text-muted">Preenchido com o último envio. Confira antes de mandar.</p>}<textarea id={`t-${r.id}`} name="text" required minLength={10} maxLength={1000} rows={4} defaultValue={r.instructions ?? last.data?.instructions ?? ""} className="field" /></ActionForm></details>
              <details open={r.status === "waiting_payment"} className="mt-2"><summary className="flex min-h-11 cursor-pointer items-center underline">Confirmar depósito</summary>
                <ActionForm action={settleCredit} button="Confirmar e liberar saldo"><input type="hidden" name="id" value={r.id} />
                  <Input id={`v-${r.id}`} name="amount" label="Valor recebido (R$)" inputMode="decimal" required defaultValue={(r.amount_cents / 100).toFixed(2).replace(".", ",")} />
                  <Input id={`d-${r.id}`} name="paid_on" label="Data do depósito" type="date" max={today()} defaultValue={today()} required />
                  <Input id={`r-${r.id}`} name="reference" label="Identificação do comprovante" required minLength={3} maxLength={120} /></ActionForm></details>
              <details className="mt-2"><summary className="flex min-h-11 cursor-pointer items-center text-muted underline">Cancelar pedido</summary>
                <ActionForm action={cancelCredit} button="Confirmar cancelamento" className="max-w-2xl"><input type="hidden" name="id" value={r.id} /><Input id={`m-${r.id}`} name="reason" label="Motivo, visível para a empresa" required minLength={5} maxLength={200} /></ActionForm></details>
            </>}
          </li>
        ))}
      </ul>
    </>
  );
}
