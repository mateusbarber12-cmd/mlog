import { CalendarDays, ChevronRight, MapPin, Package, Route, Truck, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { money } from "@/lib/format";
import { LoadTags } from "./load-terms";
import { StatusBadge, stopsText, type ServiceCard } from "./service-parts";

const part = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Bahia", ...o });
const shortDay = (iso: string) => part(iso, { day: "2-digit", month: "2-digit" });
/** "05/01 a 06/01, às 07:00". Um dia só mostra uma data. */
export const when = (s: Pick<ServiceCard, "starts_at" | "due_at">) => { const [a, b] = [shortDay(s.starts_at), shortDay(s.due_at)]; return `${a === b ? a : `${a} a ${b}`}, às ${part(s.starts_at, { hour: "2-digit", minute: "2-digit" })}`; };
export const unitName = (s: Pick<ServiceCard, "unit" | "kind">) => (s.unit === "per_day" ? "/dia" : s.unit === "per_stop" ? "/entrega" : s.kind === "freight" ? "/carga" : "/viagem");
export const amount = (s: Pick<ServiceCard, "unit" | "units">) => (s.unit === "per_day" ? `${s.units} ${s.units === 1 ? "diária" : "diárias"}` : s.unit === "per_stop" ? `${s.units} ${s.units === 1 ? "entrega" : "entregas"}` : "");
export const offerState = (s: ServiceCard) => (s.proposal?.status === "pending" ? "Proposta enviada" : s.application === "applied" ? "Candidatura enviada" : s.application === "declined" ? "Você recusou" : s.application === "withdrawn" ? "Candidatura retirada" : "");

/** "Hoje", "Amanhã" ou "Qui, 07/01", com a hora: é assim que a pessoa pensa na própria agenda. */
const startText = (iso: string) => {
  const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Bahia" }), now = new Date(), at = day(new Date(iso));
  const name = at === day(now) ? "Hoje" : at === day(new Date(now.getTime() + 864e5)) ? "Amanhã" : `${part(iso, { weekday: "short" }).replace(".", "").replace(/^./, (c) => c.toUpperCase())}, ${shortDay(iso)}`;
  return `${name}, ${part(iso, { hour: "2-digit", minute: "2-digit" })}`;
};
const looks = (kind: string): [LucideIcon, string] => (kind === "freight" ? [Truck, "bg-brand text-ink"] : kind.startsWith("helper") ? [Package, "bg-[#dcefe9] text-[#0b6455]"] : [UserRound, "bg-[#0c2a46] text-white"]);
const Chip = ({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) => <span className="flex items-center gap-1.5 rounded-full bg-[#f0f3f6] px-2 py-1 text-xs font-medium"><Icon aria-hidden className="size-3.5 shrink-0" strokeWidth={2} />{children}</span>;
const Stop = ({ end, place, detail }: { end?: boolean; place: string; detail?: string | null }) => (
  <span className="relative flex gap-3 pb-3 last:pb-0">
    {!end && <span aria-hidden className="absolute bottom-0 left-[0.4375rem] top-5 border-l-2 border-dashed border-[#c3ccd5]" />}
    {end ? <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-brand-dark" strokeWidth={2.2} /> : <span aria-hidden className="mx-0.5 mt-1.5 size-3 shrink-0 rounded-full border-[3px] border-[#0c2a46]" />}
    <span className="min-w-0"><span className="block font-semibold leading-snug">{place}</span>{detail && <span className="line-clamp-1 text-[0.8rem] text-muted">{detail}</span>}</span>
  </span>
);

/** Cartão de oferta ou de serviço na ordem em que a pessoa decide: quando, de onde para onde, com o quê e quanto paga. Tocar abre a tela completa. */
export function JobCard({ service: s, href, status, action }: { service: ServiceCard; href: string; status?: boolean; /** Faixa laranja no fim do cartão, com o próximo passo. */ action?: string }) {
  const units = amount(s), state = !status && offerState(s), [Kind, tone] = looks(s.kind), trip = !!s.destination_city && (s.destination_city !== s.origin_city || !!s.stops), days = s.unit === "per_day" && s.units > 1;
  // Bairros das entregas; some quando só repetiria o nome das cidades.
  const names = (s.cities ?? []).map((c) => c.city).join("; "), areas = s.areas === names || s.areas === s.destination_city ? null : s.areas ?? s.destination;
  return (
    <Link href={href} transitionTypes={["nav-forward"]} className="card flex h-full flex-col overflow-hidden transition-transform active:scale-[.98] motion-reduce:transform-none">
      <span className="flex items-center gap-3 px-4 pt-4">
        <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone}`}><Kind aria-hidden className="size-5" strokeWidth={1.9} /></span>
        <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{startText(s.starts_at)}</span><span className="block truncate text-[0.8rem] text-muted">{s.kind === "freight" ? s.unit === "per_day" ? "Diária com seu veículo" : s.unit === "per_stop" ? "Entregas com seu veículo" : "Carga com seu veículo" : s.modality}</span></span>
        {status && <span className="flex shrink-0 flex-col items-end gap-0.5"><StatusBadge status={s.status} unit={s.unit} late={s.late} /><span className="text-xs text-muted">Nº {s.code}</span></span>}
      </span>
      <span className="block px-4 pb-3 pt-3.5">
        <span className="block">{trip ? <><Stop place={s.origin_city} detail={s.origin} /><Stop end place={s.destination_city!} detail={areas} /></> : <Stop end place={s.origin_city} detail={s.origin} />}</span>
        <span className="mt-3 flex flex-wrap gap-1.5 empty:hidden">
          {s.vehicle_type && <Chip icon={Truck}>{s.vehicle_type}</Chip>}
          {s.stops ? <Chip icon={Package}>{stopsText(s)}</Chip> : null}
          {s.distance_km ? <Chip icon={Route}>{s.distance_km.toLocaleString("pt-BR")} km</Chip> : null}
          {days && <Chip icon={CalendarDays}>{units}, até {shortDay(s.due_at)}</Chip>}
          {(s.dedicated || s.appointment) && <LoadTags service={s} />}
        </span>
      </span>
      <span className="mt-auto flex items-center justify-between gap-3 border-t border-dashed border-[#d5dbe1] px-4 py-3">
        <span className="min-w-0"><span className="block text-xl font-semibold leading-tight tabular-nums">{money(s.unit_price_cents)}<span className="text-sm font-normal text-muted">{unitName(s)}</span></span>{units && s.units > 1 && <span className="block text-[0.8rem] font-semibold tabular-nums text-[#0b6455]">Total {money(s.value_cents)}</span>}</span>
        {!status && !state ? <span className="flex min-h-10 shrink-0 items-center gap-1 rounded-full bg-brand pl-4 pr-3 text-sm font-semibold">Ver oferta<ChevronRight aria-hidden className="size-4" /></span> : state ? <span className="shrink-0 rounded-full bg-[#dfeaf5] px-2.5 py-1.5 text-xs font-medium text-[#17466f]">{state}</span> : !action && <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />}
      </span>
      {action && <span className="flex min-h-12 items-center justify-center gap-1 bg-brand font-semibold">{action}<ChevronRight aria-hidden className="size-4.5" /></span>}
    </Link>
  );
}
