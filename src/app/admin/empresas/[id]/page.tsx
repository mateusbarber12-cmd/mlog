import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { Card, Input } from "@/components/fields";
import { companyFacts, CompanyForm, Facts, Vehicles, type Company } from "@/components/registration";
import { requireStaff } from "@/lib/auth";
import { phone } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { setLimit } from "../../review-actions";
import { DocumentReview, LinkAccount, RegistrationReview, ServiceHistory, StatusTitle } from "../../review-blocks";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { roles } = await requireStaff();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await createClient();
  const [company, members, services] = await Promise.all([
    db.from("companies").select("*").eq("id", id).maybeSingle(), db.from("company_members").select("user_id, profiles(full_name, phone, work_area, job_title, whatsapp_ok)").eq("company_id", id),
    db.from("services").select("id, code, status, starts_at, origin").eq("company_id", id).order("starts_at", { ascending: false }).limit(20),
  ]);
  for (const x of [company, members, services]) if (x.error) throw x.error;
  if (!company.data) notFound();
  const c = company.data as Company, ops = roles.some((r) => r !== "finance");
  const people = members.data as unknown as { user_id: string; profiles: { full_name: string; phone: string | null; work_area: string | null; job_title: string | null; whatsapp_ok: boolean } | null }[];
  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/admin/empresas" className="inline-flex min-h-11 items-center underline">Empresas</Link>
      <StatusTitle name={c.trade_name || c.legal_name} status={c.status} />
      {c.review_note && <p className="mt-2">Observação da análise: {c.review_note}</p>}
      {ops && <RegistrationReview id={id} table="company" status={c.status} />}
      <Card title="Dados da empresa"><Facts items={companyFacts(c)} />
        {ops && <details className="mt-4"><summary className="flex min-h-11 cursor-pointer items-center underline">Editar dados</summary><CompanyForm company={c} button="Salvar dados" /></details>}</Card>
      {roles.some((r) => r !== "operations") && <Card title="Condições comerciais" intro="O limite permite publicar além do crédito depositado. Taxas e prazos ficam em Regras.">
        <ActionForm action={setLimit} button="Salvar limite"><input type="hidden" name="id" value={id} /><Input name="limit" label="Limite pós-pago (R$)" inputMode="decimal" defaultValue={(c.credit_limit_cents / 100).toFixed(2).replace(".", ",")} /></ActionForm>
        <Link href={`/admin/financeiro/empresa/${id}`} className="mt-3 inline-flex min-h-11 items-center underline">Ver créditos e extrato</Link></Card>}
      <Card title="Pessoas com acesso">{people.length ? <ul className="mb-4">{people.map((m) => <li key={m.user_id}>{m.profiles?.full_name || "Sem nome"}{m.profiles?.phone && <span className="text-muted">, {m.profiles.job_title} em {m.profiles.work_area}, {phone(m.profiles.phone)}{m.profiles.whatsapp_ok ? " (aceita WhatsApp)" : " (não autorizou WhatsApp)"}</span>}</li>)}</ul> : <p className="mb-4 text-muted">Ninguém tem acesso ainda.</p>}{ops && <LinkAccount companyId={id} />}</Card>
      {ops && <Vehicles companyId={id} Review={DocumentReview} />}
      <ServiceHistory rows={services.data!} />
    </div>
  );
}
