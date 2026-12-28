import { CalendarDays, CircleDollarSign, HardHat, MapPin, Truck, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { money } from "@/lib/format";
import { LoadTags } from "./load-terms";
import { route, StatusBadge, stopsText, type ServiceCard } from "./service-parts";

const part = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Bahia", ...o });
const shortDay = (iso: string) => part(iso, { day: "2-digit", month: "2-digit" });
/** "05/01 a 06/01, às 07:00". Um dia só mostra uma data. */
export const when = (s: Pick<ServiceCard, "starts_at" | "due_at">) => { const [a, b] = [shortDay(s.starts_at), shortDay(s.due_at)]; return `${a === b ? a : `${a} a ${b}`}, às ${part(s.starts_at, { hour: "2-digit", minute: "2-digit" })}`; };
export const unitName = (s: Pick<ServiceCard, "unit" | "kind">) => (s.unit === "per_day" ? "/dia" : s.unit === "per_stop" ? "/entrega" : s.kind === "freight" ? "/carga" : "/viagem");
export const amount = (s: Pick<ServiceCard, "unit" | "units">) => (s.unit === "per_day" ? `${s.units} ${s.units === 1 ? "diária" : "diárias"}` : s.unit === "per_stop" ? `${s.units} ${s.units === 1 ? "entrega" : "entregas"}` : "");
export const offerState = (s: ServiceCard) => (s.proposal?.status === "pending" ? "Proposta enviada" : s.application === "applied" ? "Candidatura enviada" : s.application === "declined" ? "Você recusou" : s.application === "withdrawn" ? "Candidatura retirada" : "");

const Line = ({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) => <span className="flex items-start gap-2.5"><Icon aria-hidden className="mt-0.5 size-4.5 shrink-0 text-brand-dark" strokeWidth={1.8} /><span className="min-w-0 break-words">{children}</span></span>;

/** Cartão compacto de oferta ou de serviço: o valor primeiro, depois data, lugar e função. Tocar abre a tela completa. */
export function JobCard({ service: s, href, status }: { service: ServiceCard; href: string; status?: boolean }) {
  const units = amount(s), state = !status && offerState(s);
  return (
    <Link href={href} transitionTypes={["nav-forward"]} className="card block h-full p-4 transition-transform active:scale-[.98] motion-reduce:transform-none">
      {(status || state) && <span className="mb-2 flex flex-wrap items-center justify-between gap-2">{status ? <><StatusBadge status={s.status} unit={s.unit} late={s.late} /><span className="text-sm text-muted">Nº {s.code}</span></> : <span className="rounded-full bg-[#dfeaf5] px-3 py-1 text-sm font-medium text-[#17466f]">{state}</span>}</span>}
      <span className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="text-2xl font-semibold tabular-nums">{money(s.unit_price_cents)}<span className="text-sm font-normal text-muted">{unitName(s)}</span></span>{units && <span className="flex items-center gap-1 text-sm font-semibold tabular-nums text-[#0b6455]"><CircleDollarSign aria-hidden className="size-4" />Total {money(s.value_cents)}</span>}</span>
      <span className="mt-3 grid gap-2">
        <Line icon={CalendarDays}>{when(s)}{units && s.unit === "per_day" && <span className="text-muted"> ({units})</span>}</Line>
        <Line icon={MapPin}><span className="font-medium">{route(s)}</span>{s.stops ? <>. {stopsText(s)}{s.distance_km ? `, ${s.distance_km.toLocaleString("pt-BR")} km` : ""}{s.areas && `: ${s.areas}`}</> : <>. {s.origin}</>}</Line>
        <Line icon={HardHat}>{s.modality}</Line>
        {s.vehicle_type && <Line icon={Truck}>{s.vehicle_type}</Line>}
      </span>
      {(s.dedicated || s.appointment) && <span className="mt-3 flex flex-wrap gap-2"><LoadTags service={s} /></span>}
    </Link>
  );
}
