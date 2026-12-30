import { CalendarDays, ChevronRight, CircleDollarSign, MapPin, Package, Route, Truck, UserRound, type LucideIcon } from "lucide-react";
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

const Line = ({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) => <span className="flex items-center gap-2"><Icon aria-hidden className="size-4 shrink-0 text-brand-dark" strokeWidth={1.8} /><span className="min-w-0 truncate">{children}</span></span>;

/** Ícone e cor de cada tipo: veículo próprio, ajudante, viagem e diária de motorista. */
const looks = (kind: string): [LucideIcon, string] => (kind === "freight" ? [Truck, "bg-brand text-ink"] : kind.startsWith("helper") ? [Package, "bg-[#dcefe9] text-[#0b6455]"] : kind === "driver_trip" ? [Route, "bg-[#dfeaf5] text-[#17466f]"] : [UserRound, "bg-[#0c2a46] text-white"]);

/** Cartão compacto de oferta ou de serviço: rota e valor na primeira linha, data e lugar embaixo. Tocar abre a tela completa. */
export function JobCard({ service: s, href, status, action }: { service: ServiceCard; href: string; status?: boolean; /** Faixa laranja no fim do cartão, com o próximo passo. */ action?: string }) {
  const units = amount(s), state = !status && offerState(s), [Kind, tone] = looks(s.kind);
  return (
    <Link href={href} transitionTypes={["nav-forward"]} className="card block h-full overflow-hidden p-4 transition-transform active:scale-[.98] motion-reduce:transform-none">
      {(status || state) && <span className="mb-2 flex flex-wrap items-center justify-between gap-2">{status ? <><StatusBadge status={s.status} unit={s.unit} late={s.late} /><span className="text-xs text-muted">Nº {s.code}</span></> : <span className="rounded-full bg-[#dfeaf5] px-2.5 py-0.5 text-xs font-medium text-[#17466f]">{state}</span>}</span>}
      <span className="flex items-start justify-between gap-3">
        <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-2xl ${tone}`}><Kind className="size-5.5" strokeWidth={1.8} /></span>
        <span className="min-w-0 flex-1"><span className="block break-words font-semibold leading-snug">{route(s)}</span><span className="block text-sm text-muted">{s.modality}{s.vehicle_type && `, ${s.vehicle_type}`}</span></span>
        <span className="shrink-0 text-right"><span className="block text-lg font-semibold leading-snug tabular-nums text-[#0b6455]">{money(s.unit_price_cents)}</span><span className="block text-xs text-muted">{unitName(s).replace("/", "por ")}</span></span>
      </span>
      <span className="mt-3 grid gap-1.5 border-t border-[#edf0f3] pt-3 text-sm">
        <Line icon={CalendarDays}>{when(s)}{units && s.unit === "per_day" && ` (${units})`}</Line>
        <Line icon={MapPin}>{s.stops ? `${stopsText(s)}${s.distance_km ? `, ${s.distance_km.toLocaleString("pt-BR")} km` : ""}${s.areas ? `: ${s.areas}` : ""}` : s.origin}</Line>
        {units && <Line icon={CircleDollarSign}><span className="font-medium tabular-nums">Total {money(s.value_cents)}</span></Line>}
      </span>
      {(s.dedicated || s.appointment) && <span className="mt-3 flex flex-wrap gap-2"><LoadTags service={s} /></span>}
      {action && <span className="-mx-4 -mb-4 mt-4 flex min-h-12 items-center justify-center gap-1 bg-brand font-semibold">{action}<ChevronRight aria-hidden className="size-4.5" /></span>}
    </Link>
  );
}
