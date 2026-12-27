import { ActionForm } from "@/components/action-form";
import { Card, Input, Select } from "@/components/fields";
import { loadWallet, Reveal, Tag, WalletHead } from "@/components/wallet";
import { dateTime, money } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cancelRefund, requestRefund, saveCompanyAccount } from "@/lib/wallet-actions";
import { pixTypes, refundStatus, type CompanyAccount, type Refund } from "@/lib/wallet";
import { requireMember } from "../../access";

export default async function Page() {
  const { companyId } = await requireMember("company"), db = await createClient();
  const [w, account, list] = await Promise.all([loadWallet(companyId!),
    db.from("company_accounts").select("id, company_id, holder_name, pix_type, masked, status, review_note").eq("company_id", companyId!).eq("active", true).maybeSingle(),
    db.from("refund_requests").select("*, refund_history(status, note, changed_at)").eq("company_id", companyId!).order("created_at", { ascending: false }).order("id", { referencedTable: "refund_history" }).limit(50)]);
  for (const x of [account, list]) if (x.error) throw x.error;
  const a = account.data as CompanyAccount | null, rows = list.data as unknown as Refund[], usable = a && a.status !== "rejected";
  const form = <ActionForm action={saveCompanyAccount} button="Salvar conta" className="grid max-w-2xl gap-4 sm:grid-cols-2"><Select name="pix_type" label="Tipo da chave Pix" options={pixTypes} /><Input name="pix_key" label="Chave Pix" required maxLength={120} hint="A conta precisa estar no CNPJ da empresa." /></ActionForm>;
  return (
    <>
      <WalletHead w={w} />
      <Card title="Solicitar reembolso" intro="Você pode pedir de volta o saldo disponível. O que está reservado em serviços não entra.">
        {!usable ? <p>Primeiro, informe abaixo a conta que vai receber.</p> : w.available < 100 ? <p>Não há saldo disponível para reembolsar.</p> : (
          <ActionForm action={requestRefund} button="Pedir reembolso" resetOnOk className="max-w-sm"><input type="hidden" name="key" value={crypto.randomUUID()} /><Input name="amount" label="Valor (R$)" inputMode="decimal" required hint={`Disponível: ${money(w.available)}`} /></ActionForm>)}
      </Card>
      <Card title="Conta para receber">
        {a && <p className="flex flex-wrap items-center gap-3"><span>{a.holder_name}, Pix {a.masked}</span><Tag of={a.status === "approved" ? ["Conferida", refundStatus.refunded[1]] : a.status === "rejected" ? ["Recusada", refundStatus.declined[1]] : ["Aguardando conferência", refundStatus.requested[1]]} /></p>}
        {a?.status === "rejected" && a.review_note && <p className="mt-2">Motivo: {a.review_note}</p>}
        {usable ? <Reveal label="Trocar a conta">{form}</Reveal> : <div className={a ? "mt-4" : ""}>{form}</div>}
      </Card>
      <h2 className="mt-9">Pedidos</h2>
      {rows.length === 0 && <p className="mt-3 bg-white p-8 text-center text-muted">Nenhum pedido de reembolso.</p>}
      <ul className="mt-3 grid gap-3">{rows.map((r) => (
        <li key={r.id} className="bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-xl tabular-nums">{money(r.amount_cents)}</h3><p className="mt-1 text-muted">Pedido nº {r.code}, para {r.destination}</p></div><Tag of={refundStatus[r.status]} /></div>
          <RefundSteps rows={r.refund_history} />
          {(r.status === "requested" || r.status === "under_review") && <Reveal label="Cancelar pedido"><ActionForm action={cancelRefund} button="Confirmar cancelamento" tone="btn-line" className="hidden"><input type="hidden" name="id" value={r.id} /></ActionForm></Reveal>}
        </li>))}</ul>
    </>
  );
}
const RefundSteps = ({ rows }: { rows: Refund["refund_history"] }) => <ol className="mt-3 grid gap-1 text-[0.95rem]">{rows.map((h, i) => <li key={i}><strong className="font-semibold">{refundStatus[h.status][0]}</strong>, {dateTime(h.changed_at)}{h.note && <span className="block break-words text-muted">{h.note}</span>}</li>)}</ol>;
