import { redirect } from "next/navigation";
import { BalanceCards, loadBalances, professionalBalances, Statement, type StatementQuery } from "@/components/statement";
import { loadWallet, WalletHead } from "@/components/wallet";
import { getAccount } from "@/lib/auth";

export default async function Page({ searchParams }: { searchParams: Promise<StatementQuery> }) {
  const account = await getAccount();
  if (!account) redirect("/login");
  const query = await searchParams;
  if (!account.active || account.roles.length || !(account.companyId ?? account.professionalId)) redirect("/conta");
  if (account.companyId) return <><WalletHead w={await loadWallet(account.companyId)} /><Statement view="company" id={account.companyId} query={query} /></>;
  const id = account.professionalId!;
  return (
    <>
      <h1 className="text-3xl">Meus ganhos</h1>
      <p className="mt-2 text-lg">O valor de cada serviço aparece aqui depois que a entrega é confirmada.</p>
      <BalanceCards items={professionalBalances(await loadBalances("professional", id))} />
      <Statement view="professional" id={id} query={query} />
    </>
  );
}
