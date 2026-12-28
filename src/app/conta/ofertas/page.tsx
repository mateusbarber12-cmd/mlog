import { CalendarDays, MapPin, Route, Truck, Weight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Deck } from "@/components/deck";
import { TermList } from "@/components/load-terms";
import { OfferSummary, stopsText, type ServiceCard } from "@/components/service-parts";
import { dateTime, money } from "@/lib/format";
import { Input } from "@/components/fields";
import { answerOffer, proposePrice } from "@/lib/service-actions";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../access";

const Line = ({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) => <div className="flex gap-3"><dt><Icon aria-hidden className="mt-0.5 size-5 text-brand-dark" strokeWidth={1.8} /><span className="sr-only">{label}</span></dt><dd className="min-w-0 break-words">{children}</dd></div>;
const filters = [["", "Todas"], ["diaria", "Diárias"], ["viagem", "Viagens"], ["veiculo", "Com meu veículo"]] as const;
/** Recusada ou com candidatura retirada, mas ainda aberta. */
const passed = (s: ServiceCard) => s.application === "declined" || s.application === "withdrawn";

export default async function Page({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { professionalId } = await requireMember("professional");
  const db = await createClient(), type = (await searchParams).tipo ?? "";
  const [offers, me] = await Promise.all([db.rpc("my_offers"), db.from("professionals").select("status").eq("id", professionalId!).single()]);
  for (const x of [offers, me]) if (x.error) throw x.error;
  const all = offers.data as ServiceCard[], known = filters.some(([v]) => v && v === type), rows = !known ? all : all.filter((s) => (type === "veiculo" ? s.kind === "freight" : s.kind !== "freight" && s.unit === (type === "diaria" ? "per_day" : "per_service")));
  return (
    <>
      <h1 className="text-3xl">Ofertas para você</h1>
      <p className="mt-1 text-muted">Serviços das suas cidades que combinam com seu cadastro.</p>
      {all.length > 0 && <nav aria-label="Tipo de oferta" className="mt-4 flex gap-2 flex-wrap">{filters.map(([v, label]) => <Link key={v} href={v ? `?tipo=${v}` : "?"} aria-current={(known ? type : "") === v ? "page" : undefined} className="flex min-h-11 shrink-0 items-center rounded-full border border-[#d9d9d9] bg-white px-5 aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-white">{label}</Link>)}</nav>}
      {rows.length === 0 && <p className="mt-4 bg-white p-8 text-center">{all.length ? "Nenhuma oferta deste tipo agora. " : me.data!.status === "approved" ? "Nenhuma oferta agora. " : "As ofertas aparecem quando seu cadastro for aprovado. "}<Link href="/conta" className="underline">Ver cadastro e cidades</Link></p>}
      {rows.length > 0 && <div className="mt-4"><Deck key={type} label="Ofertas" unit="Oferta" desktop="md:grid md:grid-cols-2 md:gap-4">
        {rows.map((s) => (
          <li key={s.id} id={`oferta-${s.code}`} className="flex scroll-mt-24 flex-col bg-white p-5">
            <OfferSummary service={s} heading />
            <dl className="mt-4 grid gap-2 border-t border-[#ededed] pt-4">
              <Line icon={CalendarDays} label="Período">{dateTime(s.starts_at)} até {dateTime(s.due_at)}</Line>
              <Line icon={MapPin} label={s.destination ? "Coleta e entrega" : "Local"}>{s.destination ? <>Coleta: {s.origin}<br />{s.stops ? `Entregas: ${stopsText(s)} em ${s.destination_city}` : `Entrega: ${s.destination}`}</> : s.origin}</Line>
              {s.areas && <Line icon={Route} label="Bairros">{!s.destination && `${stopsText(s)}: `}{s.areas}</Line>}
              {s.vehicle_type && <Line icon={Truck} label="Veículo">{s.vehicle_type}</Line>}
              {s.weight_kg && <Line icon={Weight} label="Peso">{Number(s.weight_kg).toLocaleString("pt-BR")} kg</Line>}
            </dl>
            <TermList service={s} />
            {s.notes && <p className="mt-3 whitespace-pre-line break-words">{s.notes}</p>}
            <p className="mt-3 text-sm text-muted">Empresa: {s.company}</p>
            <div className="mt-auto pt-1 [&_button]:w-full">
              {passed(s) && <p role="status" className="mt-4 rounded-2xl bg-[#f3f3f3] p-3 text-center">{s.application === "withdrawn" ? "Você retirou a candidatura." : "Você recusou."} A oferta continua aberta se mudar de ideia.</p>}
              {s.application === "applied" ? <p role="status" className="mt-4 rounded-2xl bg-green-100 p-3 text-center font-medium text-green-950">Você se candidatou. Aguarde a empresa escolher.</p> : <ActionForm action={answerOffer} button="Tenho interesse" tone="btn-main" className="hidden"><input type="hidden" name="id" value={s.id} /><input type="hidden" name="yes" value="true" /></ActionForm>}
              {s.proposal && <p role="status" className="mt-4 rounded-2xl bg-peach p-3 text-center">{s.proposal.status === "pending" ? `Você propôs ${money(s.proposal.unit_price_cents)}. Aguarde a resposta da empresa.` : s.proposal.status === "refused" ? "A empresa não aceitou sua proposta. A carga continua aberta pelo valor publicado." : "Sua proposta para esta carga foi encerrada."}</p>}
              {s.kind === "freight" && !s.proposal && !passed(s) && <details className="mt-3"><summary className="flex min-h-11 cursor-pointer items-center justify-center underline underline-offset-4">Propor outro valor</summary><ActionForm action={proposePrice} button="Enviar proposta" className="grid gap-3"><input type="hidden" name="id" value={s.id} /><Input id={`valor-${s.id}`} name="price" label={s.unit === "per_day" ? "Quanto você pede por diária (R$)" : s.unit === "per_stop" ? "Quanto você pede por entrega (R$)" : "Quanto você pede pela carga (R$)"} inputMode="decimal" required maxLength={20} /><Input id={`motivo-${s.id}`} name="reason" label="Motivo (a empresa vai ver)" required minLength={5} maxLength={300} /><p className="text-sm text-muted">Vale uma proposta por carga. Se a empresa aceitar, você ainda confirma antes de fechar.</p></ActionForm></details>}
              {!passed(s) && <ActionForm action={answerOffer} button={s.application === "applied" ? "Retirar candidatura" : "Não tenho interesse"} tone="btn-line" className="hidden"><input type="hidden" name="id" value={s.id} /><input type="hidden" name="yes" value="false" /></ActionForm>}
            </div>
          </li>
        ))}
      </Deck></div>}
    </>
  );
}
