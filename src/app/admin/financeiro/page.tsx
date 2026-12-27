import { BalanceCards, loadBalances, Statement, type StatementQuery } from "@/components/statement";
import { requireStaff } from "@/lib/auth";

export default async function Page({ searchParams }: { searchParams: Promise<StatementQuery> }) {
  await requireStaff("admin", "finance");
  const [b, query] = await Promise.all([loadBalances("mlog"), searchParams]);
  return (
    <>
      <h1 className="text-3xl">Financeiro</h1>
      <p className="mt-2 max-w-3xl">Só contas reais. A plataforma ainda não está ligada a um parceiro financeiro.</p>
      <BalanceCards items={[
        ["Saldo no parceiro", b.mlog_bank ?? 0, "Depósitos menos saídas"], ["Das empresas", (b.company_credit ?? 0) + (b.company_reserved ?? 0) + (b.company_refunding ?? 0), "Saldo, reservas e reembolsos"],
        ["Dos profissionais", (b.professional_held ?? 0) + (b.professional_payable ?? 0) + (b.professional_blocked ?? 0), "Retido, liberado e bloqueado"], ["Receita da MLOG", b.mlog_fee_revenue ?? 0, "Taxas e parte das multas"],
      ]} />
      <Statement view="mlog" query={query} links />
    </>
  );
}
