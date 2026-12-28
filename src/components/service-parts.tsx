import type { LoadTerms } from "@/lib/load-terms";
import { LoadTags } from "./load-terms";
import Link from "next/link";
import { dateTime, money } from "@/lib/format";
import { serviceStatus, statusLabel } from "@/lib/service-status";
import { createClient } from "@/lib/supabase/server";

export type ServiceCard = { id: string; code: number; status: string; late: boolean; modality: string; kind: string; unit: "per_day" | "per_service" | "per_stop"; company: string; origin: string; origin_city: string; destination: string | null; destination_city: string | null; starts_at: string; due_at: string; vehicle_type: string | null; cnh: string | null; weight_kg: number | null; volume_m3: number | null; unit_price_cents: number; units: number; value_cents: number; notes: string | null; stops: number | null; areas: string | null; professional?: string | null; application?: string | null; proposal?: { status: "pending" | "accepted" | "refused" | "withdrawn"; unit_price_cents: number } | null } & LoadTerms;
export const route = (s: Pick<ServiceCard, "origin_city" | "destination_city">) => (s.destination_city && s.destination_city !== s.origin_city ? `${s.origin_city} para ${s.destination_city}` : s.origin_city);
export const priceText = (s: Pick<ServiceCard, "unit" | "units" | "unit_price_cents" | "kind">) => (s.unit === "per_day" ? `${s.units} ${s.units === 1 ? "diária" : "diárias"} de ${money(s.unit_price_cents)}` : s.unit === "per_stop" ? `${s.units} ${s.units === 1 ? "entrega" : "entregas"} de ${money(s.unit_price_cents)}` : s.kind === "freight" ? "Valor da carga" : "Valor da viagem");
export const stopsText = (s: Pick<ServiceCard, "stops" | "unit">) => (s.stops ? `${s.stops} ${s.stops === 1 ? "parada" : "paradas"}${s.unit === "per_day" ? " por dia" : ""}` : "");
/** Resumo de uma oferta: função, trajeto e valor. */
export function OfferSummary({ service: s, heading }: { service: ServiceCard; heading?: boolean }) {
  const Title = heading ? "h2" : "span";
  return <><span className="flex flex-wrap gap-2"><span className="inline-block rounded-full bg-peach px-3 py-1 text-sm font-medium text-brand-dark">{s.modality}</span><LoadTags service={s} /></span><Title className="mt-3 block text-xl font-semibold">{route(s)}</Title><span className="mt-2 block text-2xl font-semibold tabular-nums">{money(s.value_cents)}</span><span className="block text-muted">{priceText(s)}{!heading && `, ${dateTime(s.starts_at)}`}</span>{!heading && s.stops && <span className="mt-1 block break-words">{stopsText(s)}{s.distance_km ? `, ${s.distance_km.toLocaleString("pt-BR")} km${s.unit === "per_day" ? " por dia" : ""}` : ""}: {s.areas}</span>}</>;
}
const stages: [string, string, string][] = [["awaiting_pickup", "Aceito", "Aceito"], ["in_progress", "Em viagem", "Em serviço"], ["delivered", "Entregue", "Concluído"], ["awaiting_payment", "Confirmado", "Confirmado"], ["paid", "Pago", "Pago"]];
/** Mostra em que etapa o serviço está, depois do aceite. */
export function Progress({ status, unit }: { status: string; unit: string }) {
  const at = stages.findIndex(([k]) => k === status);
  if (at < 0) return null;
  return <ol aria-label="Etapas do serviço" className="mt-5 grid grid-cols-5 gap-1">{stages.map(([k, trip, daily], i) => <li key={k} aria-current={i === at ? "step" : undefined} className={`border-t-4 pt-2 text-[0.68rem] sm:text-sm ${i <= at ? "border-brand" : "border-[#dcdcdc] text-muted"} ${i === at ? "font-semibold" : ""}`}>{unit === "per_day" ? daily : trip}</li>)}</ol>;
}
export function StatusBadge({ status, unit, late }: { status: string; unit?: string; late?: boolean }) {
  const tone = status === "cancelled" ? "bg-red-100 text-red-950" : ["awaiting_payment", "paid"].includes(status) ? "bg-green-100 text-green-950" : "bg-amber-100 text-amber-950";
  return <span className="inline-flex flex-wrap gap-2"><span className={`rounded px-2 py-0.5 text-sm font-semibold ${tone}`}>{statusLabel(status, unit)}</span>{late && <span className="rounded bg-red-800 px-2 py-0.5 text-sm font-semibold text-white">Em atraso</span>}</span>;
}
export type ListQuery = { grupo?: string; situacao?: string; busca?: string; cidade?: string; de?: string; ate?: string; atraso?: string; pagina?: string };
const date = (v?: string) => (v && /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v) && new Date(v).toISOString().startsWith(v) ? v : null);

export async function ServiceList({ base, query, showCompany, hideProfessional, filters }: { base: string; query: ListQuery; showCompany?: boolean; hideProfessional?: boolean; filters?: boolean }) {
  const db = await createClient(), page = Math.min(10000, Math.max(1, Math.trunc(Number(query.pagina)) || 1));
  const group = query.grupo === "encerrados" ? "done" : query.grupo === "todos" ? null : "open", status = query.situacao && query.situacao in serviceStatus ? query.situacao : null;
  const [list, regions] = await Promise.all([
    db.rpc("list_services", { p_group: status ? null : group, p_status: status, p_search: (query.busca ?? "").slice(0, 80), p_region: /^\d{1,9}$/.test(query.cidade ?? "") ? Number(query.cidade) : null, p_from: date(query.de), p_to: date(query.ate), p_late: query.atraso === "1", p_page: page }),
    filters ? db.from("regions").select("id, city").order("city") : { data: [], error: null },
  ]);
  if (list.error) throw list.error;
  if (regions.error) throw regions.error;
  const rows = list.data as ServiceCard[];
  const link = (o: Record<string, string>) => `${base}?${new URLSearchParams(Object.entries({ ...query, ...o }).filter((e): e is [string, string] => !!e[1]))}`;
  return (
    <>
      <nav aria-label="Grupo" className="mt-5 flex gap-1 overflow-x-auto">
        {[["", "Abertos"], ["encerrados", "Encerrados"], ["todos", "Todos"]].map(([v, label]) => <Link key={v} href={link({ grupo: v, situacao: "", pagina: "" })} aria-current={!status && (query.grupo ?? "") === v ? "page" : undefined} className="flex min-h-11 shrink-0 items-center rounded-md px-4 font-medium aria-[current=page]:bg-[#0c2a46] aria-[current=page]:text-white">{label}</Link>)}
      </nav>
      {filters && (
        <form className="mt-4 grid items-end gap-3 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
          <input type="hidden" name="grupo" value={query.grupo ?? ""} />
          <div><label className="label" htmlFor="busca">Empresa, profissional ou número</label><input id="busca" name="busca" defaultValue={query.busca} className="field" /></div>
          <div><label className="label" htmlFor="cidade">Cidade</label><select id="cidade" name="cidade" defaultValue={query.cidade} className="field"><option value="">Todas</option>{regions.data!.map((r) => <option key={r.id} value={r.id}>{r.city}</option>)}</select></div>
          <div><label className="label" htmlFor="situacao">Situação</label><select id="situacao" name="situacao" defaultValue={status ?? ""} className="field"><option value="">Todas do grupo</option>{Object.entries(serviceStatus).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="atraso" value="1" defaultChecked={query.atraso === "1"} className="size-5 accent-brand-dark" />Só em atraso</label>
          <div><label className="label" htmlFor="de">Início de</label><input id="de" name="de" type="date" defaultValue={query.de} className="field" /></div>
          <div><label className="label" htmlFor="ate">Início até</label><input id="ate" name="ate" type="date" defaultValue={query.ate} className="field" /></div>
          <button className="btn-line">Filtrar</button>
        </form>
      )}
      {rows.length === 0 && <p className="mt-4 bg-white p-10 text-center text-muted">Nenhum serviço encontrado.</p>}
      <ul className="mt-4 grid gap-3">
        {rows.slice(0, 20).map((s) => (
          <li key={s.id}><Link href={`${base}/${s.id}`} className="block bg-white p-5 hover:outline-2 hover:outline-ink">
            <span className="flex flex-wrap items-start justify-between gap-2"><span className="text-lg font-semibold">Nº {s.code}: {route(s)}</span><StatusBadge status={s.status} unit={s.unit} late={s.late} /></span>
            <span className="mt-1 block">{s.modality} · {dateTime(s.starts_at)}</span>
            {s.stops && <span className="mt-1 block break-words">{stopsText(s)}: {s.areas}</span>}
            <span className="mt-1 block text-muted">{[showCompany && s.company, !hideProfessional && (s.professional ?? "Sem profissional")].filter(Boolean).join(" · ")} · <span className="tabular-nums">{money(s.value_cents)}</span></span></Link></li>
        ))}
      </ul>
      <div className="mt-5 flex justify-between">{page > 1 ? <Link className="btn-line" href={link({ pagina: String(page - 1) })}>Anterior</Link> : <span />}{rows.length > 20 && <Link className="btn-line" href={link({ pagina: String(page + 1) })}>Próxima</Link>}</div>
    </>
  );
}
