import Link from "next/link";
import { Card } from "@/components/fields";
import { IncidentForm } from "@/components/incident-form";
import { day } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../../access";

type Row = { id: string; code: number; origin: string; starts_at: string; professionals: { full_name: string } | null };
export default async function Page() {
  const { companyId } = await requireMember("company");
  const { data, error } = await (await createClient()).from("services").select("id, code, origin, starts_at, professionals(full_name)").eq("company_id", companyId!).not("professional_id", "is", null).neq("status", "professional_selected").order("starts_at", { ascending: false }).limit(200);
  if (error) throw error;
  const rows = data as unknown as Row[];
  return (
    <>
      <Link href="/conta/ocorrencias" className="inline-flex min-h-11 items-center underline underline-offset-4">Ocorrências</Link>
      <h1>Registrar sinistro ou infração</h1>
      <Card title="Dados da ocorrência">{rows.length ? <IncidentForm base="/conta/servicos" services={rows.map((s) => ({ value: s.id, label: `Nº ${s.code}, ${day(s.starts_at)}, ${s.professionals?.full_name ?? s.origin}` }))} /> : <p className="text-muted">Você ainda não tem serviço aceito por um profissional. Quando tiver, dá para registrar aqui.</p>}</Card>
    </>
  );
}
