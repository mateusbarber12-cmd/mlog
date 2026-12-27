import { MapPin, Star, Truck, Weight } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { AvailableVehicle } from "@/lib/available-vehicle";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../access";

/** Veículos com motorista que a empresa pode chamar para uma carga. */
export default async function Page({ searchParams }: { searchParams: Promise<{ cidade?: string; tipo?: string }> }) {
  const { companyId } = await requireMember("company"), q = await searchParams, db = await createClient();
  const id = (v?: string) => (/^\d{1,9}$/.test(v ?? "") ? Number(v) : null), region = id(q.cidade), type = id(q.tipo);
  const company = await db.from("companies").select("status").eq("id", companyId!).single();
  if (company.error) throw company.error;
  if (company.data.status !== "approved") redirect("/conta");
  const [list, regions, types] = await Promise.all([db.rpc("available_vehicles", { p_region: region, p_type: type }), db.from("regions").select("id, city").eq("active", true).order("city"), db.from("vehicle_types").select("id, name").eq("active", true).order("id")]);
  for (const x of [list, regions, types]) if (x.error) throw x.error;
  const rows = list.data as AvailableVehicle[];
  return (
    <>
      <h1>Veículos com motorista</h1>
      <p className="mt-2 text-muted">Escolha um veículo e publique a carga. O dono dirige e precisa aceitar o convite.</p>
      <form className="mt-5 grid items-end gap-3 bg-white p-5 sm:grid-cols-[1fr_1fr_auto]">
        <div><label className="label" htmlFor="cidade">Cidade da coleta</label><select id="cidade" name="cidade" defaultValue={region ?? ""} className="field"><option value="">Todas</option>{regions.data!.map((r) => <option key={r.id} value={r.id}>{r.city}</option>)}</select></div>
        <div><label className="label" htmlFor="tipo">Tipo de veículo</label><select id="tipo" name="tipo" defaultValue={type ?? ""} className="field"><option value="">Todos</option>{types.data!.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
        <button className="btn-line">Buscar</button>
      </form>
      {rows.length === 0 && <div className="mt-4 bg-white p-8"><p>Nenhum veículo aprovado {region || type ? "com esses filtros" : "por enquanto"}.</p><p className="mt-1 text-muted">Você pode publicar a carga assim mesmo. Quem tiver o veículo certo vê a oferta e se candidata.</p><Link href="/conta/servicos/novo?carga=1" className="btn-main mt-5">Publicar carga</Link></div>}
      <ul className="mt-4 grid gap-4 md:grid-cols-2">
        {rows.map((v) => (
          <li key={v.id} className="flex flex-col bg-white p-5 sm:p-6">
            <div className="flex items-start gap-4"><span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-2xl bg-peach text-brand-dark"><Truck strokeWidth={1.8} /></span><div><h2 className="text-xl!">{v.type}</h2><p className="text-muted">{v.body ? `Carroceria ${v.body.toLowerCase()}, com ` : "Com "}{v.driver}</p></div></div>
            <dl className="mt-4 mb-5 grid gap-2 border-t border-[#ededed] pt-4">
              {v.capacity_kg && <div className="flex gap-3"><dt><Weight aria-hidden className="size-5 text-brand-dark" strokeWidth={1.8} /><span className="sr-only">Capacidade</span></dt><dd>Até {v.capacity_kg.toLocaleString("pt-BR")} kg</dd></div>}
              <div className="flex gap-3"><dt><MapPin aria-hidden className="size-5 text-brand-dark" strokeWidth={1.8} /><span className="sr-only">Região</span></dt><dd>{v.city ? `${v.city}, atende ` : "Atende "}{v.cities} {v.cities === 1 ? "cidade" : "cidades"}</dd></div>
              <div className="flex gap-3"><dt><Star aria-hidden className="size-5 text-brand-dark" strokeWidth={1.8} /><span className="sr-only">Avaliação</span></dt><dd>{v.points} pontos, {v.rating ? `nota ${Number(v.rating).toLocaleString("pt-BR")}` : "sem avaliação"}, {v.done} {v.done === 1 ? "serviço concluído" : "serviços concluídos"}</dd></div>
            </dl>
            <Link href={`/conta/servicos/novo?veiculo=${v.id}`} className="btn-main mt-auto self-start">Escolher este veículo</Link>
          </li>
        ))}
      </ul>
    </>
  );
}
