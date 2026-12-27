import Link from "next/link";
import { Badge, statusLabels, type Status } from "@/components/registration";
import type { Balances } from "@/components/statement";
import { requireStaff } from "@/lib/auth";
import { money } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

type Holder = { id: string; name: string; status: Status; balances: Balances };

export default async function Page({ searchParams }: { searchParams: Promise<{ lista?: string; busca?: string; pagina?: string }> }) {
  await requireStaff("admin", "finance");
  const q = await searchParams, pros = q.lista === "profissionais", search = (q.busca ?? "").trim().slice(0, 80);
  const page = Math.min(10000, Math.max(1, Math.trunc(Number(q.pagina)) || 1));
  const { data, error } = await (await createClient()).rpc("finance_holders", { p_view: pros ? "professional" : "company", p_search: search, p_page: page });
  if (error) throw error;
  const rows = data as Holder[], lista = pros ? "profissionais" : "empresas";
  const link = (n: number) => `?${new URLSearchParams({ lista, busca: search, pagina: String(n) })}`;
  const cols: [string, (b: Balances) => number][] = pros
    ? [["Liberado", (b) => b.professional_payable ?? 0], ["Retido", (b) => b.professional_held ?? 0], ["Bloqueado", (b) => b.professional_blocked ?? 0]]
    : [["Disponível", (b) => b.company_credit ?? 0], ["Reservado", (b) => b.company_reserved ?? 0], ["Em reembolso", (b) => b.company_refunding ?? 0]];
  return (
    <>
      <h1 className="text-3xl">{pros ? "Saldos dos profissionais" : "Saldos das empresas"}</h1>
      <form className="mt-4 flex gap-2"><input type="hidden" name="lista" value={lista} /><input name="busca" aria-label="Buscar por nome" placeholder="Nome" defaultValue={search} className="field max-w-sm" /><button className="btn-line">Buscar</button></form>
      {rows.length === 0 && <p className="mt-4 bg-white p-10 text-center text-muted">Nenhum cadastro encontrado.</p>}
      <ul className="mt-4 divide-y divide-line bg-white">
        {rows.slice(0, 20).map((r) => (
          <li key={r.id}><Link href={`/admin/financeiro/${pros ? "profissional" : "empresa"}/${r.id}`} className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 px-5 py-4 hover:bg-soft">
            <span className="flex flex-wrap items-center gap-3"><span className="text-lg font-semibold">{r.name}</span><Badge status={r.status} label={statusLabels[r.status]} /></span>
            <span className="flex flex-wrap gap-x-8 gap-y-1">{cols.map(([label, get]) => <span key={label}><span className="block text-sm text-muted">{label}</span><span className="font-semibold tabular-nums">{money(get(r.balances))}</span></span>)}</span></Link></li>
        ))}
      </ul>
      <div className="mt-5 flex justify-between">{page > 1 ? <Link className="btn-line" href={link(page - 1)}>Anterior</Link> : <span />}{rows.length > 20 && <Link className="btn-line" href={link(page + 1)}>Próxima</Link>}</div>
    </>
  );
}
