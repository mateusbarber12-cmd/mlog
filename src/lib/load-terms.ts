import { money } from "./format";

/** Combinado da carga com veículo do motorista. As opções são conferidas de novo no banco. */
export const fuelOptions = { driver: "Motorista, já incluído no valor", company: "Empresa paga à parte" } as const;
export const tollOptions = { none: "Não há pedágio no trajeto", company: "Empresa paga à parte" } as const;
export const unloadingOptions = { recipient: "Cliente que recebe", company: "Ajudante da empresa", driver: "Motorista" } as const;
export type LoadTerms = { distance_km: number | null; dedicated: boolean; appointment: string | null; fuel: keyof typeof fuelOptions | null; toll: keyof typeof tollOptions | null; unloading: keyof typeof unloadingOptions | null };

type Priced = LoadTerms & { unit: string; unit_price_cents: number; value_cents: number };
/** Linhas para a oferta, o convite e o detalhe. Vazio nas cargas publicadas antes deste recurso. */
export function termRows(s: Priced): [string, string][] {
  if (!s.distance_km) return [];
  const daily = s.unit === "per_day", km = `${s.distance_km.toLocaleString("pt-BR")} km${daily ? " por dia" : ""}, cerca de ${money(Math.round((daily ? s.unit_price_cents : s.value_cents) / s.distance_km))} por km`;
  return [["Distância estimada", km], ...(s.dedicated ? [["Carga dedicada", "Veículo só para esta carga"]] as [string, string][] : []), ["Agendamento", s.appointment ?? "Sem hora marcada"],
    ["Combustível", fuelOptions[s.fuel!]], ["Pedágio", tollOptions[s.toll!]], ["Descarga", unloadingOptions[s.unloading!]]];
}
