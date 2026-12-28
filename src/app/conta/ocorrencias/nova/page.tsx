import Link from "next/link";
import { Card } from "@/components/fields";
import { IncidentForm } from "@/components/incident-form";
import { day } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../../access";

type Row = { id: string; code: number; origin: string; starts_at: string; professionals: { full_name: string } | null };
export default async function Page({ searchParams }: { searchParams: Promise<{ servico?: string }> }) {
  const { companyId, professionalId } = await requireMember(), { servico } = await searchParams, db = await createClient();
  let label: { value: string; label: string }[];
  if (companyId) {
    const { data, error } = await db.from("services").select("id, code, origin, starts_at, professionals(full_name)").eq("company_id", companyId).not("professional_id", "is", null).neq("status", "professional_selected").order("starts_at", { ascending: false }).limit(200);
    if (error) throw error;
    label = (data as unknown as Row[]).map((s) => ({ value: s.id, label: `Nº ${s.code}, ${day(s.starts_at)}, ${s.professionals?.full_name ?? s.origin}` }));
  } else {
    const { data, error } = await db.rpc("list_services");
    if (error) throw error;
    label = (data as { id: string; code: number; origin_city: string; starts_at: string; status: string; company: string }[]).filter((s) => !["professional_selected", "cancelled"].includes(s.status)).map((s) => ({ value: s.id, label: `Nº ${s.code}, ${day(s.starts_at)}, ${s.company}` }));
  }
  const current = label.find((s) => s.value === servico)?.value ?? (label.length === 1 ? label[0].value : undefined);
  const now = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bahia", dateStyle: "short", timeStyle: "short" }).format(new Date()).replace(" ", "T");
  return (
    <>
      <Link href="/conta/ocorrencias" className="inline-flex min-h-11 items-center underline underline-offset-4">Ocorrências</Link>
      <h1>Registrar ocorrência</h1>
      {professionalId && <p className="mt-3 rounded-2xl bg-red-50 p-4 font-medium text-red-900">Alguém ferido? Ligue antes para o SAMU, <a href="tel:192" className="underline">192</a>.</p>}
      <Card title="O que aconteceu">{label.length ? <IncidentForm key={current} base="/conta/servicos" start={professionalId ? "other" : "claim"} current={current} now={professionalId ? now : undefined} services={label} /> : <p className="text-muted">{professionalId ? "Você ainda não tem serviço aceito. Quando tiver, dá para registrar aqui." : "Você ainda não tem serviço aceito por um profissional. Quando tiver, dá para registrar aqui."}</p>}</Card>
    </>
  );
}
