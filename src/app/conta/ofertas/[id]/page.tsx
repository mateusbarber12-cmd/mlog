import { Building2, CalendarDays, MapPin, Route, SearchX, Truck, Weight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { EmptyState } from "@/components/empty-state";
import { Input } from "@/components/fields";
import { amount, unitName } from "@/components/job-card";
import { LoadTags, TermList } from "@/components/load-terms";
import { route, stopsText, type ServiceCard } from "@/components/service-parts";
import { dateTime, money } from "@/lib/format";
import { answerOffer, proposePrice } from "@/lib/service-actions";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../../access";

const Line = ({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) => <div className="flex gap-3 py-3"><Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-brand-dark" strokeWidth={1.8} /><div className="min-w-0"><dt className="text-sm text-muted">{label}</dt><dd className="break-words font-medium">{children}</dd></div></div>;

/** Oferta completa, com os botões presos no fim da tela. Só abre ofertas que a pessoa pode ver. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireMember("professional");
  const { id } = await params, { data, error } = await (await createClient()).rpc("my_offers");
  if (error) throw error;
  const s = (data as ServiceCard[]).find((x) => x.id === id);
  if (!s) return <EmptyState icon={SearchX} title="Esta oferta não está mais aberta" text="Ela pode ter sido preenchida ou cancelada."><Link href="/conta/ofertas" className="btn-main">Ver outras ofertas</Link></EmptyState>;
  /** Recusada ou com candidatura retirada, mas ainda aberta. */
  const passed = s.application === "declined" || s.application === "withdrawn", applied = s.application === "applied", hid = <input type="hidden" name="id" value={s.id} />;
  return (
    <article>
      <div className="card p-5">
        <div className="flex flex-wrap gap-2"><span className="rounded-full bg-peach px-3 py-1 text-sm font-medium text-brand-dark">{s.modality}</span><LoadTags service={s} /></div>
        <h1 className="mt-3">{route(s)}</h1>
        <p className="mt-2 text-[2rem] font-semibold leading-tight tabular-nums">{money(s.unit_price_cents)}<span className="text-base font-normal text-muted">{unitName(s)}</span></p>
        {amount(s) && <p className="mt-1 font-medium text-[#0b6455]">{amount(s)}, total de {money(s.value_cents)}</p>}
      </div>
      <dl className="card mt-3 divide-y divide-[#edf0f3] px-5 py-2">
        <Line icon={CalendarDays} label="Período">{dateTime(s.starts_at)} até {dateTime(s.due_at)}</Line>
        <Line icon={MapPin} label={s.destination ? "Coleta e entrega" : "Local"}>{s.destination ? <>Coleta: {s.origin}<br />{s.stops ? `Entregas: ${stopsText(s)} em ${s.destination_city}` : `Entrega: ${s.destination}`}</> : s.origin}</Line>
        {s.areas && <Line icon={Route} label={s.cities ? "Cidades e bairros" : "Bairros"}>{!s.destination && `${stopsText(s)}: `}{s.areas}</Line>}
        {s.vehicle_type && <Line icon={Truck} label="Veículo">{s.vehicle_type}</Line>}
        {s.weight_kg && <Line icon={Weight} label="Peso">{Number(s.weight_kg).toLocaleString("pt-BR")} kg</Line>}
        <Line icon={Building2} label="Empresa">{s.company}</Line>
      </dl>
      <div className="card mt-3 px-5 pb-5 pt-1 empty:hidden"><TermList service={s} />{s.notes && <div className="mt-4"><h2 className="text-base!">Observações</h2><p className="mt-1 whitespace-pre-line break-words">{s.notes}</p></div>}</div>
      {s.proposal && <p role="status" className="mt-3 rounded-2xl bg-peach p-4 text-center">{s.proposal.status === "pending" ? `Você propôs ${money(s.proposal.unit_price_cents)}. Aguarde a resposta da empresa.` : s.proposal.status === "refused" ? "A empresa não aceitou sua proposta. A carga continua aberta pelo valor publicado." : "Sua proposta para esta carga foi encerrada."}</p>}
      {s.kind === "freight" && !s.proposal && !passed && <details className="card mt-3 px-5 py-2"><summary className="flex min-h-11 cursor-pointer items-center font-medium">Propor outro valor</summary><div className="pb-4 [&_button]:w-full"><ActionForm action={proposePrice} button="Enviar proposta" className="grid gap-3">{hid}<Input name="price" label={s.unit === "per_day" ? "Quanto você pede por diária (R$)" : s.unit === "per_stop" ? "Quanto você pede por entrega (R$)" : "Quanto você pede pela carga (R$)"} inputMode="decimal" required maxLength={20} /><Input name="reason" label="Motivo (a empresa vai ver)" required minLength={5} maxLength={300} /><p className="text-sm text-muted">Vale uma proposta por carga. Se a empresa aceitar, você ainda confirma antes de fechar.</p></ActionForm></div></details>}
      <div className="dock [&_button]:w-full [&_button]:whitespace-nowrap [&_button]:px-1 [&_form>div]:mt-0">
        {passed && <p role="status" className="mb-3 text-center text-sm">{s.application === "withdrawn" ? "Você retirou a candidatura." : "Você recusou."} A oferta continua aberta se mudar de ideia.</p>}
        <div className={passed || applied ? "" : "grid grid-cols-2 items-start [&_button]:max-[24.5rem]:text-[0.82rem] gap-2.5"}>
        {applied ? <p role="status" className="mb-3 text-center font-medium text-green-950">Você se candidatou. Aguarde a empresa escolher.</p> : <ActionForm action={answerOffer} button="Tenho interesse" tone="btn-main" className="hidden">{hid}<input type="hidden" name="yes" value="true" /></ActionForm>}
        {!passed && <div className={applied ? "" : "-order-1"}><ActionForm action={answerOffer} button={applied ? "Retirar candidatura" : "Não tenho interesse"} tone="btn-line" className="hidden">{hid}<input type="hidden" name="yes" value="false" /></ActionForm></div>}
        </div>
      </div>
    </article>
  );
}
