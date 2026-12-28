import Link from "next/link";
import { InvoiceReview } from "@/components/invoice";
import { Badge } from "@/components/registration";
import { cnpj, dateTime, money } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

type Row = { id: string; number: string; amount_cents: number; status: string; review_note: string | null; created_at: string; service_id: string; services: { code: number; professionals: { full_name: string; business_cnpj: string | null } | null } };

/** Fila de notas que os prestadores emitiram para a Mlog. */
export default async function Page({ searchParams }: { searchParams: Promise<{ situacao?: string }> }) {
  const all = (await searchParams).situacao === "todas";
  let q = (await createClient()).from("service_invoices").select("id, number, amount_cents, status, review_note, created_at, service_id, services(code, professionals(full_name, business_cnpj))").order("created_at", { ascending: !all }).limit(100);
  if (!all) q = q.eq("status", "pending");
  const { data, error } = await q;
  if (error) throw error;
  const rows = data as unknown as Row[];
  return (
    <>
      <h1 className="text-3xl">Notas dos prestadores</h1>
      <p className="mt-2 text-lg">Confira se a nota saiu para o CNPJ da Mlog, com o CNPJ e o valor abaixo. Aprovar não paga: depois, libere o valor no serviço.</p>
      <nav aria-label="Situação" className="mt-4 flex gap-1">{([["/admin/financeiro/notas", "Para conferir", !all], ["/admin/financeiro/notas?situacao=todas", "Todas", all]] as const).map(([href, l, on]) => <Link key={href} href={href} aria-current={on ? "page" : undefined} className="flex min-h-11 items-center rounded-md px-4 font-medium aria-[current=page]:bg-[#0c2a46] aria-[current=page]:text-white">{l}</Link>)}</nav>
      {rows.length === 0 && <p className="mt-4 bg-white p-10 text-center text-muted">Nenhuma nota {all ? "ainda" : "para conferir"}.</p>}
      <ul className="mt-4 grid gap-4">{rows.map((r) => { const p = r.services.professionals; return (
        <li key={r.id} className="bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3"><h2 className="text-xl">{p?.full_name}: {money(r.amount_cents)}</h2><Badge status={r.status} /></div>
          <p className="mt-1 text-muted">Nota {r.number}, CNPJ {p?.business_cnpj ? cnpj(p.business_cnpj) : "não informado"}, enviada em {dateTime(r.created_at)}</p>
          <p className="flex flex-wrap gap-x-5"><a href={`/documentos/${r.id}`} target="_blank" className="inline-flex min-h-11 items-center underline">Abrir nota</a><Link href={`/admin/servicos/${r.service_id}`} className="inline-flex min-h-11 items-center underline">Serviço nº {r.services.code}</Link></p>
          {r.review_note && <p>Motivo: {r.review_note}</p>}
          {r.status === "pending" && <InvoiceReview id={r.id} />}
        </li>); })}</ul>
    </>
  );
}
