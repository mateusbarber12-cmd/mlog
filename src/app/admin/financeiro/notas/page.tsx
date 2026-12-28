import Link from "next/link";
import { IssueInvoice, type ClientInvoice, type Deposit } from "@/components/client-invoice";
import { InvoiceForm } from "@/components/invoice-form";
import { InvoiceReview } from "@/components/invoice";
import { Badge } from "@/components/registration";
import { cnpj, dateTime, money } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

type Row = { id: string; number: string; amount_cents: number; status: string; review_note: string | null; created_at: string; service_id: string; services: { code: number; professionals: { full_name: string; business_cnpj: string | null } | null } };

const Tabs = ({ on }: { on: number }) => <nav aria-label="Situação" className="mt-4 flex flex-wrap gap-1">{["Prestadores: conferir", "Prestadores: todas", "Empresas: depósitos"].map((l, i) => <Link key={l} href={`/admin/financeiro/notas${["", "?situacao=todas", "?situacao=depositos"][i]}`} aria-current={i === on ? "page" : undefined} className="flex min-h-11 items-center rounded-md px-4 font-medium aria-[current=page]:bg-[#0c2a46] aria-[current=page]:text-white">{l}</Link>)}</nav>;

/** Nota que a Mlog emite para a empresa, uma por depósito confirmado. */
async function Deposits() {
  const db = await createClient();
  const [open, issued] = await Promise.all([db.rpc("deposits_to_invoice"), db.from("client_invoices").select("*, companies(legal_name, trade_name)").order("created_at", { ascending: false }).limit(100)]);
  if (open.error) throw open.error;
  if (issued.error) throw issued.error;
  const rows = open.data as Deposit[], done = issued.data as unknown as (ClientInvoice & { companies: { legal_name: string; trade_name: string | null } })[];
  return (
    <>
      <h1 className="text-3xl">Notas para as empresas</h1>
      <p className="mt-2 text-lg">Uma nota por depósito confirmado, no valor depositado. Emita no emissor de notas e anexe o arquivo aqui.</p>
      <Tabs on={2} />
      {rows.length === 0 && <p className="mt-4 bg-white p-10 text-center text-muted">Nenhum depósito sem nota.</p>}
      <ul className="mt-4 grid gap-4">{rows.map((d) => <li key={d.id} className="bg-white p-5 sm:p-6"><h2 className="text-xl">{d.legal_name}: {money(d.amount_cents)}</h2><p className="mt-1 text-muted">{d.description}, registrado em {dateTime(d.created_at)}</p><details><summary className="flex min-h-11 cursor-pointer items-center underline">Emitir e anexar nota</summary><IssueInvoice deposit={d} /></details></li>)}</ul>
      {done.length > 0 && <><h2 className="mt-9 text-2xl">Emitidas</h2><ul className="mt-3 grid gap-3">{done.map((n) => <li key={n.id} className="bg-white p-5"><p><strong>{n.companies.trade_name || n.companies.legal_name}</strong>: nota {n.number}, {money(n.amount_cents)}</p><p className="text-muted">Anexada em {dateTime(n.created_at)}{n.replaced_at && `, trocada em ${dateTime(n.replaced_at)}`}</p><a href={`/documentos/${n.id}`} target="_blank" className="inline-flex min-h-11 items-center underline">Abrir nota</a>{!n.replaced_at && <details><summary className="flex min-h-11 cursor-pointer items-center text-muted underline">Trocar nota</summary><InvoiceForm id={n.transaction_id} deposit={{ company: n.company_id }} /></details>}</li>)}</ul></>}
    </>
  );
}

/** Fila de notas que os prestadores emitiram para a Mlog. */
export default async function Page({ searchParams }: { searchParams: Promise<{ situacao?: string }> }) {
  const view = (await searchParams).situacao;
  if (view === "depositos") return <Deposits />;
  const all = view === "todas";
  let q = (await createClient()).from("service_invoices").select("id, number, amount_cents, status, review_note, created_at, service_id, services(code, professionals(full_name, business_cnpj))").order("created_at", { ascending: !all }).limit(100);
  if (!all) q = q.eq("status", "pending");
  const { data, error } = await q;
  if (error) throw error;
  const rows = data as unknown as Row[];
  return (
    <>
      <h1 className="text-3xl">Notas dos prestadores</h1>
      <p className="mt-2 text-lg">Confira se a nota saiu para o CNPJ da Mlog, com o CNPJ e o valor abaixo. Aprovar não paga: depois, libere o valor no serviço.</p>
      <Tabs on={all ? 1 : 0} />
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
