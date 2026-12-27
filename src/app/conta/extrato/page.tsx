import { redirect } from "next/navigation";
import { BalanceCards, companyBalances, loadBalances, professionalBalances, Statement, type StatementQuery } from "@/components/statement";
import { getAccount } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { FinanceTabs } from "./tabs";

export default async function Page({ searchParams }: { searchParams: Promise<StatementQuery> }) {
  const account = await getAccount();
  if (!account) redirect("/login");
  const id = account.companyId ?? account.professionalId;
  if (!account.active || account.roles.length || !id) redirect("/conta");
  const view = account.companyId ? "company" : "professional";
  const [b, query] = await Promise.all([loadBalances(view, id), searchParams]);
  let limit = 0;
  if (view === "company") {
    const { data, error } = await (await createClient()).from("companies").select("credit_limit_cents").eq("id", id).single();
    if (error) throw error;
    limit = data.credit_limit_cents;
  }
  return (
    <>
      <h1 className="text-3xl">{view === "company" ? "Finanças" : "Meus ganhos"}</h1>
      {view === "company" ? <FinanceTabs /> : <p className="mt-2 text-lg">O valor de cada serviço aparece aqui depois que a entrega é confirmada.</p>}
      <BalanceCards items={view === "company" ? companyBalances(b, limit) : professionalBalances(b)} />
      <Statement view={view} id={id} query={query} />
    </>
  );
}
