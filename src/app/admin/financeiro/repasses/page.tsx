import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Input } from "@/components/fields";
import type { Balances } from "@/components/statement";
import { Blocked } from "@/components/wallet";
import { requireStaff } from "@/lib/auth";
import { dateTime, money, today } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { revealAccount } from "../../review-actions";
import { recordPayout } from "../actions";
import { PayoutItems } from "./items";

type Payee = { id: string; name: string; holder: string | null; masked: string | null; balances: Balances; items: { service_id: string; code: number; kind: string; cents: number; since: string }[] };

export default async function Page() {
  const { roles } = await requireStaff("admin", "finance");
  const { data, error } = await (await createClient()).rpc("list_payouts");
  if (error) throw error;
  const settings = await (await createClient()).from("payment_settings").select("manual_enabled").single();
  if (settings.error) throw settings.error;
  const rows = data as Payee[];
  return (
    <>
      <h1 className="text-3xl">Pagamentos aos profissionais</h1>
      <p className="mt-2 max-w-3xl">Registre aqui só o que o parceiro financeiro já pagou. A plataforma não envia dinheiro sozinha.</p>
      {!settings.data.manual_enabled && <Blocked staff />}
      {rows.length === 0 && <p className="mt-4 bg-white p-10 text-center text-muted">Nenhum valor liberado aguardando pagamento.</p>}
      {rows.map((p) => {
        const blocked = p.balances.professional_blocked ?? 0;
        return (
          <section key={p.id} aria-label={p.name} className="mt-4 bg-white p-5 sm:p-6">
            <h2 className="text-2xl"><Link href={`/admin/financeiro/profissional/${p.id}`} className="underline">{p.name}</Link></h2>
            <p className="mt-1">Liberado: <strong>{money(p.balances.professional_payable ?? 0)}</strong>{blocked > 0 && `. Bloqueado: ${money(blocked)}`}</p>
            {p.masked ? <p className="mt-1">Conta de {p.holder}: Pix {p.masked}</p> : <p className="mt-1 font-medium text-red-800">O profissional ainda não informou a conta para recebimento.</p>}
            {p.masked && roles.includes("finance") && <ActionForm action={revealAccount} button="Ver chave Pix" className="hidden"><input type="hidden" name="id" value={p.id} /></ActionForm>}
            {p.masked && settings.data.manual_enabled && (
              <ActionForm action={recordPayout} button="Registrar pagamento" className="mt-4 grid gap-4 sm:grid-cols-2">
                <input type="hidden" name="id" value={p.id} /><input type="hidden" name="key" value={crypto.randomUUID()} />
                <PayoutItems items={p.items.map((i) => ({ id: i.service_id, label: `Serviço nº ${i.code}${i.kind === "cancellation" ? " (multa de cancelamento)" : ""}, liberado em ${dateTime(i.since)}`, cents: i.cents }))} />
                <Input id={`d-${p.id}`} name="paid_on" label="Data do Pix" type="date" max={today()} defaultValue={today()} required />
                <Input id={`r-${p.id}`} name="reference" label="Identificação do comprovante" required maxLength={120} />
              </ActionForm>)}
          </section>
        );
      })}
    </>
  );
}
