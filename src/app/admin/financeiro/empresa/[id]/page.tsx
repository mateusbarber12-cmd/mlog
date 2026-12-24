import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { Card, Input } from "@/components/fields";
import { BalanceCards, companyBalances, loadBalances, Statement, type StatementQuery } from "@/components/statement";
import { requireStaff } from "@/lib/auth";
import { today } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { moveCredit } from "../../actions";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<StatementQuery> }) {
  await requireStaff("admin", "finance");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { data: c, error } = await (await createClient()).from("companies").select("legal_name, trade_name, credit_limit_cents").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!c) notFound();
  const [b, query] = await Promise.all([loadBalances("company", id), searchParams]);
  const form = (type: string, button: string, date: string) => (
    <ActionForm action={moveCredit} button={button} resetOnOk>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="key" value={crypto.randomUUID()} /><input type="hidden" name="type" value={type} />
      <Input id={`${type}-v`} name="amount" label="Valor (R$)" inputMode="decimal" required />
      <Input id={`${type}-d`} name="paid_on" label={date} type="date" max={today()} defaultValue={today()} required />
      <Input id={`${type}-r`} name="reference" label="Identificação do comprovante" required maxLength={120} />
    </ActionForm>
  );
  return (
    <>
      <h1 className="text-3xl">{c.trade_name || c.legal_name}</h1>
      <BalanceCards items={companyBalances(b, c.credit_limit_cents)} />
      <Card title="Registrar depósito" intro="Registre só depois de conferir a entrada no banco. O valor vira crédito da empresa.">{form("record_deposit", "Registrar depósito", "Data do depósito")}</Card>
      <Card title="Registrar devolução" intro="Para dinheiro que já saiu do banco da MLOG de volta para a empresa."><details><summary className="flex min-h-11 cursor-pointer items-center underline">Abrir formulário</summary><div className="mt-2">{form("refund_company", "Registrar devolução", "Data da devolução")}</div></details></Card>
      <Statement view="company" id={id} query={query} links />
    </>
  );
}
