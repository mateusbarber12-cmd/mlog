import { Search } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { JobCard } from "@/components/job-card";
import type { ServiceCard } from "@/components/service-parts";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../access";

const filters = [["", "Todas"], ["diaria", "Diárias"], ["viagem", "Viagens"], ["veiculo", "Com meu veículo"]] as const;

export default async function Page({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { professionalId } = await requireMember("professional");
  const db = await createClient(), type = (await searchParams).tipo ?? "";
  const [offers, me] = await Promise.all([db.rpc("my_offers"), db.from("professionals").select("status").eq("id", professionalId!).single()]);
  for (const x of [offers, me]) if (x.error) throw x.error;
  const all = offers.data as ServiceCard[], known = filters.some(([v]) => v && v === type), rows = !known ? all : all.filter((s) => (type === "veiculo" ? s.kind === "freight" : s.kind !== "freight" && s.unit === (type === "diaria" ? "per_day" : "per_service")));
  const approved = me.data!.status === "approved";
  return (
    <>
      <h1>Ofertas para você</h1>
      {all.length > 0 && <nav aria-label="Tipo de oferta" data-swipe className="no-bar -mx-4 flex gap-2 overflow-x-auto px-4">{filters.map(([v, label]) => <Link key={v} href={v ? `?tipo=${v}` : "?"} aria-current={(known ? type : "") === v ? "page" : undefined} className="flex min-h-11 shrink-0 items-center rounded-full border border-[#d5dbe1] bg-white px-4 aria-[current=page]:border-[#0c2a46] aria-[current=page]:bg-[#0c2a46] aria-[current=page]:font-medium aria-[current=page]:text-white">{label}</Link>)}</nav>}
      {rows.length === 0 && <EmptyState icon={Search} title={all.length ? "Nada deste tipo agora" : approved ? "Nenhuma oferta agora" : "Cadastro em análise"} text={all.length ? "Veja os outros tipos de oferta." : approved ? "Quando surgir um serviço nas suas cidades, você recebe um aviso." : "As ofertas abrem quando seu cadastro for aprovado."}>{!all.length && <Link href="/conta/cadastro#cidades" className="btn-main">Ver cadastro e cidades</Link>}</EmptyState>}
      <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">{rows.map((s) => <li key={s.id}><JobCard service={s} href={`/conta/ofertas/${s.id}`} /></li>)}</ul>
    </>
  );
}
