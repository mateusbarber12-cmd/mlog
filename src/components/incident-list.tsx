import Link from "next/link";
import { dateTime } from "@/lib/format";
import { incidentTitle, kinds, type Incident } from "@/lib/incidents";
import { createClient } from "@/lib/supabase/server";

type Row = Incident & { id: string; description: string; resolution: string | null; resolved_at: string | null; created_at: string; services: { id: string; code: number; companies: { legal_name: string } | null } };
export type IncidentQuery = { situacao?: string; tipo?: string };
/** Lista usada pela empresa e pela equipe. O banco limita o que cada um vê. */
export async function IncidentList({ query, base, services, companyId, professionalId }: { query: IncidentQuery; base: string; services: string; companyId?: string; professionalId?: string }) {
  const all = query.situacao === "todas", type = query.tipo && query.tipo in kinds ? query.tipo : "";
  let q = (await createClient()).from("service_occurrences").select("*, services!inner(id, code, company_id, companies(legal_name))").order("created_at", { ascending: false }).limit(100);
  if (companyId) q = q.eq("services.company_id", companyId);
  if (professionalId) q = q.eq("professional_id", professionalId);
  if (!all) q = q.is("resolved_at", null);
  if (type) q = q.eq("kind", type);
  const { data, error } = await q;
  if (error) throw error;
  const rows = data as unknown as Row[], link = (tipo: string, situacao: string) => { const p = new URLSearchParams({ ...(tipo && { tipo }), ...(situacao && { situacao }) }).toString(); return p ? `${base}?${p}` : base; };
  const tab = "flex min-h-11 items-center rounded-full border border-line bg-white px-4 aria-[current=page]:border-brand aria-[current=page]:bg-peach aria-[current=page]:font-semibold";
  return (
    <>
      <nav aria-label="Tipo" className="mt-5 flex flex-wrap gap-2">{[["", "Tudo"], ["claim", "Sinistros"], ["fine", "Infrações"], ["other", "Na rota e outras"]].map(([v, l]) => <Link key={v} href={link(v, all ? "todas" : "")} aria-current={v === type ? "page" : undefined} className={tab}>{l}</Link>)}</nav>
      <nav aria-label="Situação" className="mt-2 flex flex-wrap gap-2">{[["", "Em aberto"], ["todas", "Todas"]].map(([v, l]) => <Link key={v} href={link(type, v)} aria-current={(v === "todas") === all ? "page" : undefined} className={tab}>{l}</Link>)}</nav>
      {rows.length === 0 && <p className="mt-4 bg-white p-10 text-center text-muted">{all ? "Nada registrado." : "Nenhuma ocorrência em aberto."}</p>}
      <ul className="mt-4 grid gap-3">{rows.map((o) => (
        <li key={o.id} className="bg-white p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl">{incidentTitle(o)}</h2><span className={`rounded-full px-3 py-1 text-sm font-semibold ${o.resolved_at ? "bg-green-100 text-green-950" : "bg-amber-100 text-amber-950"}`}>{o.resolved_at ? "Resolvida" : "Em análise"}</span></div>
          {o.injured && !o.resolved_at && <p className="mt-1 font-semibold text-red-800">Com pessoa ferida</p>}
          <p className="mt-2 break-words">{o.description}</p>{o.resolution && <p className="mt-2 break-words">Solução: {o.resolution}</p>}
          <p className="mt-2 text-sm text-muted">{!companyId && o.services.companies && `${o.services.companies.legal_name}, `}registrada em {dateTime(o.created_at)}</p>
          <Link href={`${services}/${o.services.id}#ocorrencias`} className="mt-1 inline-flex min-h-11 items-center underline underline-offset-4">Abrir serviço nº {o.services.code}</Link></li>))}</ul>
    </>
  );
}
