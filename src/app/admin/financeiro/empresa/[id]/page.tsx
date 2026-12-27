import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { Card, Input } from "@/components/fields";
import { BalanceCards, companyBalances, loadBalances, Statement, type StatementQuery } from "@/components/statement";
import { Blocked, loadWallet } from "@/components/wallet";
import { requireStaff } from "@/lib/auth";
import { today } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { moveCredit } from "../../actions";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<StatementQuery> }) {
  await requireStaff("admin", "finance");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { data: c, error } = await (await createClient()).from("companies").select("legal_name, trade_name, is_test").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!c) notFound();
  const [b, { mode }, query] = await Promise.all([loadBalances("company", id), loadWallet(id), searchParams]);
  return (
    <>
      <h1 className="text-3xl">{c.trade_name || c.legal_name}</h1>
      <BalanceCards items={companyBalances(b)} />
      {mode === "blocked" && <Blocked staff />}
      {c.is_test && <p className="mt-4 bg-white p-5"><strong>Conta de teste.</strong> Depósitos, pagamentos e reembolsos passam pelo simulador, sem dinheiro real.</p>}
      {mode === "manual" && <Card title="Registrar depósito" intro="Registre só o que o parceiro financeiro já confirmou. O valor vira saldo da empresa.">
        <ActionForm action={moveCredit} button="Registrar depósito" resetOnOk>
          <input type="hidden" name="id" value={id} /><input type="hidden" name="key" value={crypto.randomUUID()} />
          <Input name="amount" label="Valor (R$)" inputMode="decimal" required />
          <Input name="paid_on" label="Data do depósito" type="date" max={today()} defaultValue={today()} required />
          <Input name="reference" label="Identificação do comprovante" required maxLength={120} />
        </ActionForm></Card>}
      <Statement view="company" id={id} query={query} links />
    </>
  );
}
