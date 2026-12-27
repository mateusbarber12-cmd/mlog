import Link from "next/link";
import { dateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../access";

const levels: Record<string, string> = { low: "Baixa", medium: "Média", high: "Alta" };
type Row = { id: string; severity: string; description: string; resolution: string | null; resolved_at: string | null; created_at: string; services: { id: string; code: number; origin: string } };

export default async function Page({ searchParams }: { searchParams: Promise<{ situacao?: string }> }) {
  const { companyId } = await requireMember("company"), all = (await searchParams).situacao === "todas";
  let q = (await createClient()).from("service_occurrences").select("id, severity, description, resolution, resolved_at, created_at, services!inner(id, code, origin, company_id)").eq("services.company_id", companyId!).order("created_at", { ascending: false }).limit(100);
  if (!all) q = q.is("resolved_at", null);
  const { data, error } = await q;
  if (error) throw error;
  const rows = data as unknown as Row[];
  return (
    <>
      <h1>Ocorrências</h1>
      <p className="mt-2 text-muted">Problemas registrados nos seus serviços. Para registrar um novo, abra o serviço.</p>
      <nav aria-label="Situação" className="mt-5 flex gap-1">{[["", "Em aberto"], ["todas", "Todas"]].map(([v, l]) => <Link key={v} href={v ? `?situacao=${v}` : "/conta/ocorrencias"} aria-current={(v === "todas") === all ? "page" : undefined} className="flex min-h-11 items-center px-4 font-medium aria-[current=page]:bg-ink aria-[current=page]:text-white">{l}</Link>)}</nav>
      {rows.length === 0 && <p className="mt-4 bg-white p-10 text-center text-muted">{all ? "Nenhuma ocorrência registrada." : "Nenhuma ocorrência em aberto."}</p>}
      <ul className="mt-4 grid gap-3">
        {rows.map((o) => (
          <li key={o.id} className="bg-white p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-2"><h2><Link href={`/conta/servicos/${o.services.id}`} className="underline underline-offset-4">Serviço nº {o.services.code}</Link></h2>
            <span className={`rounded-full px-3 py-1 text-sm font-semibold ${o.resolved_at ? "bg-green-100 text-green-950" : "bg-amber-100 text-amber-950"}`}>{o.resolved_at ? "Resolvida" : `Gravidade ${levels[o.severity]?.toLowerCase() ?? o.severity}`}</span></div>
            <p className="mt-2 break-words">{o.description}</p>{o.resolution && <p className="mt-2 break-words">Solução: {o.resolution}</p>}<p className="mt-2 text-sm text-muted">{dateTime(o.created_at)}, {o.services.origin}</p></li>
        ))}
      </ul>
    </>
  );
}
