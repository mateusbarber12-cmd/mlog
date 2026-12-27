import { fuelOptions, tollOptions, unloadingOptions, termRows } from "@/lib/load-terms";
import { Select } from "./fields";
import type { ServiceCard } from "./service-parts";

const list = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));
/** Perguntas que evitam discussão depois: quem paga e quem faz. */
export const TermFields = () => <>
  <Select name="fuel" label="Combustível" empty="Escolha" required options={list(fuelOptions)} />
  <Select name="toll" label="Pedágio" empty="Escolha" required options={list(tollOptions)} />
  <Select name="unloading" label="Quem descarrega" empty="Escolha" required options={list(unloadingOptions)} />
</>;
export function TermList({ service }: { service: ServiceCard }) {
  const rows = termRows(service);
  if (!rows.length) return null;
  return <section aria-label="Combinado da carga" className="mt-4 rounded-2xl bg-[#f6f6f7] p-4"><h3 className="font-semibold">Combinado da carga</h3><dl className="mt-2 grid gap-2">{rows.map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="whitespace-pre-line break-words">{v}</dd></div>)}</dl></section>;
}
export function LoadTags({ service: s }: { service: ServiceCard }) {
  return <>{s.dedicated && <span className="inline-block rounded-full bg-[#0c2a46] px-3 py-1 text-sm font-medium text-white">Dedicada</span>}{s.appointment && <span className="inline-block rounded-full bg-[#dfeaf5] px-3 py-1 text-sm font-medium text-[#17466f]">Com agendamento</span>}</>;
}
