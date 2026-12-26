import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { Card, Input } from "@/components/fields";
import { BalanceCards, loadBalances, professionalBalances, Statement, type StatementQuery } from "@/components/statement";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { moveBlock } from "../../actions";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<StatementQuery> }) {
  await requireStaff("admin", "finance");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { data: p, error } = await (await createClient()).from("professionals").select("full_name").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!p) notFound();
  const [b, query] = await Promise.all([loadBalances("professional", id), searchParams]);
  const form = (block: boolean) => (
    <ActionForm action={moveBlock} button={block ? "Bloquear valor" : "Desbloquear valor"} resetOnOk className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="key" value={crypto.randomUUID()} /><input type="hidden" name="block" value={String(block)} />
      <Input id={`b-${block}-v`} name="amount" label="Valor (R$)" inputMode="decimal" required /><Input id={`b-${block}-r`} name="reason" label="Motivo (o profissional vai ver)" required maxLength={200} />
    </ActionForm>
  );
  return (
    <>
      <h1 className="text-3xl">{p.full_name}</h1>
      <BalanceCards items={professionalBalances(b)} />
      {(b.professional_payable ?? 0) > 0 && <Card title="Bloquear saldo" intro="Separa parte do valor liberado durante uma análise.">{form(true)}</Card>}
      {(b.professional_blocked ?? 0) > 0 && <Card title="Desbloquear saldo" intro="Devolve o valor para o saldo liberado.">{form(false)}</Card>}
      <Statement view="professional" id={id} query={query} links />
    </>
  );
}
