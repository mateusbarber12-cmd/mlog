import { ActionForm } from "@/components/action-form";
import { AddCredit, CopyButton } from "@/components/credit-form";
import { BalanceCards, companyBalances, loadBalances } from "@/components/statement";
import { creditStatus, type CreditRequest } from "@/lib/credit";
import { dateTime, day, money, today } from "@/lib/format";
import { cancelCredit } from "@/lib/panel-actions";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../../access";
import { FinanceTabs } from "../tabs";

const plus = (iso: string, days: number) => new Date(Date.parse(iso) + days * 864e5).toISOString().slice(0, 10);

export default async function Page({ searchParams }: { searchParams: Promise<{ adicionar?: string }> }) {
  const { companyId } = await requireMember("company"), db = await createClient();
  const [b, company, list, query] = await Promise.all([loadBalances("company", companyId), db.from("companies").select("credit_limit_cents, status").eq("id", companyId!).single(),
    db.from("credit_requests").select("*").eq("company_id", companyId!).order("created_at", { ascending: false }).limit(50), searchParams]);
  for (const x of [company, list]) if (x.error) throw x.error;
  const rows = list.data as CreditRequest[], now = today();
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3"><h1>Finanças</h1>{company.data!.status === "approved" && <AddCredit min={now} max={plus(now, 30)} initial={plus(now, 1)} start={query.adicionar === "1"} />}</div>
      <FinanceTabs />
      <BalanceCards items={companyBalances(b, company.data!.credit_limit_cents)} />
      <h2 className="mt-9">Pedidos de saldo</h2>
      {rows.length === 0 && <p className="mt-3 bg-white p-8 text-center text-muted">Nenhum pedido ainda. Use “Adicionar saldo” para fazer o primeiro.</p>}
      <ul className="mt-3 grid gap-3">
        {rows.map((r) => (
          <li key={r.id} className="bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-xl tabular-nums">{money(r.amount_cents)}</h3><p className="mt-1 text-muted">Pedido nº {r.code}, feito em {dateTime(r.created_at)}. Previsto para {day(r.due_on)}.</p></div>
              <span className={`rounded-full px-3 py-1 text-sm font-semibold ${creditStatus[r.status][1]}`}>{creditStatus[r.status][0]}</span></div>
            {r.status === "waiting_payment" && r.instructions && <div className="mt-4 rounded-2xl bg-[#eef4f9] p-5"><p className="font-semibold">Como pagar</p><p className="mt-2 whitespace-pre-wrap break-words">{r.instructions}</p><div className="mt-4 flex flex-wrap items-center gap-4"><CopyButton text={r.instructions} /><p className="text-sm text-muted">Antes de pagar, confira se o recebedor é a Mlog.</p></div></div>}
            {r.cancel_reason && <p className="mt-3">Motivo: {r.cancel_reason}</p>}
            {(r.status === "open" || r.status === "waiting_payment") && <details className="mt-3"><summary className="flex min-h-11 cursor-pointer items-center text-muted underline underline-offset-4">Cancelar pedido</summary><ActionForm action={cancelCredit} button="Confirmar cancelamento" tone="btn-line" className="hidden"><input type="hidden" name="id" value={r.id} /></ActionForm></details>}
          </li>
        ))}
      </ul>
    </>
  );
}
