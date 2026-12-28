import { CalendarDays, CircleAlert, LockKeyhole, Route, Truck } from "lucide-react";
import Link from "next/link";
import { pendingItems } from "@/components/registration";
import { priceText, route, stopsText, type ServiceCard } from "@/components/service-parts";
import { day, money } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { loadStart } from "../start";

type Offer = Pick<ServiceCard, "modality" | "kind" | "unit" | "units" | "unit_price_cents" | "value_cents" | "origin_city" | "destination_city" | "vehicle_type" | "stops" | "distance_km" | "dedicated"> & { day: string };
export type Preview = { cities: number; total: number; offers: Offer[] };
export async function loadPreview() {
  const { data, error } = await (await createClient()).rpc("preview_offers");
  if (error) throw error;
  return data as Preview;
}

/** Ofertas reais da região, para quem ainda está em análise. O banco não envia empresa, endereço nem observações. */
export async function OfferPreview({ start }: { start: Awaited<ReturnType<typeof loadStart>> }) {
  const [{ cities, total, offers }, items] = await Promise.all([loadPreview(), pendingItems(start.id)]);
  const missing = [...(start.unsigned ? ["Contrato da Mlog: falta aceitar"] : []), ...items];
  return (
    <>
      <h1 className="text-3xl">Ofertas na sua região</h1>
      <p className="mt-1 text-muted">Uma prévia dos serviços abertos para a sua função. A empresa e o endereço aparecem depois da aprovação.</p>
      <section id="falta" className="mt-5 scroll-mt-24 bg-white p-6">
        <h2>{missing.length ? "O que falta para se candidatar" : "Falta só a aprovação da Mlog"}</h2>
        {missing.length ? <ul className="mt-3 grid gap-2">{missing.map((x) => <li key={x} className="flex gap-3"><CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-brand-dark" />{x}</li>)}</ul> : <p className="mt-2 text-muted">Seus dados já foram enviados. Você recebe um aviso quando o cadastro for aprovado.</p>}
        {missing.length > 0 && <Link href={start.unsigned ? "/conta/contrato" : "/conta/cadastro"} className="btn-main mt-5">{start.unsigned ? "Ler o contrato" : "Completar cadastro"}</Link>}
      </section>
      {offers.length === 0 && <p className="mt-4 bg-white p-8 text-center">{cities ? <>Nenhum serviço aberto nas suas cidades agora. <Link href="/conta/cadastro#cidades" className="underline">Atender mais cidades</Link></> : <>Escolha as cidades que você atende para ver os serviços abertos. <Link href="/conta/cadastro#cidades" className="underline">Escolher cidades</Link></>}</p>}
      <ul className="mt-4 grid gap-4 md:grid-cols-2">
        {offers.map((s, i) => (
          <li key={i} className="flex flex-col bg-white p-5">
            <span className="flex flex-wrap gap-2"><span className="rounded-full bg-peach px-3 py-1 text-sm font-medium text-brand-dark">{s.modality}</span>{s.dedicated && <span className="rounded-full bg-[#f3f3f3] px-3 py-1 text-sm font-medium">Carga dedicada</span>}</span>
            <h2 className="mt-3 text-xl">{route(s)}</h2>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{money(s.value_cents)}</p><p className="text-muted">{priceText(s)}</p>
            <ul className="mb-4 mt-4 grid gap-2 border-t border-[#ededed] pt-4">
              <li className="flex gap-3"><CalendarDays aria-hidden className="size-5 text-brand-dark" />{day(s.day)}</li>
              {s.vehicle_type && <li className="flex gap-3"><Truck aria-hidden className="size-5 text-brand-dark" />{s.vehicle_type}</li>}
              {s.stops && <li className="flex gap-3"><Route aria-hidden className="size-5 text-brand-dark" />{stopsText(s)}{s.distance_km ? `, ${s.distance_km.toLocaleString("pt-BR")} km` : ""}</li>}
            </ul>
            <Link href="#falta" className="btn-line mt-auto w-full"><LockKeyhole aria-hidden className="mr-2 size-4" />Ver o que falta</Link>
          </li>
        ))}
      </ul>
      {total > offers.length && <p className="mt-4 text-center text-muted">Mostrando {offers.length} de {total} serviços.</p>}
      {offers.length > 0 && <p className="mt-4 text-sm text-muted">Estes serviços podem ser preenchidos antes da sua aprovação. Dependendo do serviço, a empresa também pede categoria de CNH ou tipo de veículo.</p>}
    </>
  );
}
