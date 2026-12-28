import { redirect } from "next/navigation";
import { loadBalances, professionalBalances, Statement, type StatementQuery } from "@/components/statement";
import { loadWallet, WalletHead } from "@/components/wallet";
import { getAccount } from "@/lib/auth";
import { money } from "@/lib/format";

export default async function Page({ searchParams }: { searchParams: Promise<StatementQuery> }) {
  const account = await getAccount();
  if (!account) redirect("/login");
  const query = await searchParams;
  if (!account.active || account.roles.length || !(account.companyId ?? account.professionalId)) redirect("/conta");
  if (account.companyId) return <><WalletHead w={await loadWallet(account.companyId)} /><Statement view="company" id={account.companyId} query={query} /></>;
  const id = account.professionalId!;
  return (
    <>
      <h1>Meus ganhos</h1>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-4 rounded-[1.5rem] bg-[#0c2a46] p-5 text-white">{professionalBalances(await loadBalances("professional", id)).map(([k, v, note], i) => <div key={k} className={i ? "border-t border-white/20 pt-3" : "col-span-2"}><dt className="text-[#dbe4ec]">{k}</dt><dd className={`font-semibold tabular-nums ${i ? "text-lg" : "text-2xl"}`}>{money(v)}</dd><dd className="text-sm text-[#dbe4ec]">{note}</dd></div>)}</dl>
      <p className="mt-3 px-1 text-sm text-muted">O valor de cada serviço aparece aqui depois que a entrega é confirmada.</p>
      <Statement view="professional" id={id} query={query} />
    </>
  );
}
