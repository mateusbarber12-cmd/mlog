import { termRows } from "@/lib/load-terms";
import type { ServiceCard } from "./service-parts";

export function TermList({ service }: { service: ServiceCard }) {
  const rows = termRows(service);
  if (!rows.length) return null;
  const title = service.distance_km ? "Combinado da carga" : "Combinado do serviço";
  return <section aria-label={title} className="mt-4 rounded-2xl bg-[#f6f6f7] p-4"><h3 className="font-semibold">{title}</h3><dl className="mt-2 grid gap-2">{rows.map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="whitespace-pre-line break-words">{v}</dd></div>)}</dl></section>;
}
export function LoadTags({ service: s }: { service: ServiceCard }) {
  return <>{s.dedicated && <span className="inline-block rounded-full bg-[#0c2a46] px-3 py-1 text-sm font-medium text-white">Dedicada</span>}{s.appointment && <span className="inline-block rounded-full bg-[#dfeaf5] px-3 py-1 text-sm font-medium text-[#17466f]">Com agendamento</span>}</>;
}
