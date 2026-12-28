import { money } from "./format";

export const closedPrice = "Combustível, ajudante e descarga são por conta do motorista e já estão no valor.";
/** Combinado da carga com veículo do motorista. Estas opções só aparecem em cargas antigas. */
export const fuelOptions = { driver: "Motorista, já incluído no valor", company: "Empresa paga à parte" } as const;
export const tollOptions = { none: "Não há pedágio no trajeto", company: "Empresa paga à parte" } as const;
export const unloadingOptions = { recipient: "Cliente que recebe", company: "Ajudante da empresa", driver: "Motorista" } as const;
/** Vestimenta e equipamentos. As chaves são as mesmas conferidas no banco. */
export const dressOptions = { trousers: "Calça comprida", closed_shoes: "Sapato fechado", boots: "Botina de segurança", vest: "Colete refletivo", helmet: "Capacete", gloves: "Luvas" } as const;
/** Exigidos em todo serviço. O banco acrescenta estes itens ao publicar. */
export const baseDress = ["closed_shoes", "vest"];
/** Carga fracionada, em regra, fica fora do piso mínimo da ANTT. */
export const loadKinds = { full: "Lotação", partial: "Fracionada" } as const;
export const cargoOptions = { general: "Carga geral", neo: "Neogranel", chilled: "Frigorificada ou aquecida", bulk: "Granel sólido" } as const;
export type LoadTerms = { load_kind: keyof typeof loadKinds | null; cargo: keyof typeof cargoOptions | null; toll_cents: number | null; insurance_by: "company" | "driver" | null; floor_cents: number | null; dress: (keyof typeof dressOptions)[] | null; dress_note: string | null; distance_km: number | null; dedicated: boolean; appointment: string | null; fuel: keyof typeof fuelOptions | null; toll: keyof typeof tollOptions | null; unloading: keyof typeof unloadingOptions | null };

type Priced = LoadTerms & { unit: string; unit_price_cents: number; value_cents: number };
/** Linhas para a oferta, o convite e o detalhe. Vazio nas cargas publicadas antes deste recurso. */
export function termRows(s: Priced): [string, string][] {
  const dress = Object.entries(dressOptions).filter(([k]) => s.dress?.includes(k as keyof typeof dressOptions)).map(([, v]) => v).join(", ");
  const wear: [string, string][] = dress || s.dress_note ? [["Vestimenta obrigatória", [dress, s.dress_note].filter(Boolean).join("\n")]] : [];
  if (!s.distance_km) return wear;
  const daily = s.unit === "per_day", km = `${s.distance_km.toLocaleString("pt-BR")} km${daily ? " por dia" : ""}, cerca de ${money(Math.round((daily ? s.unit_price_cents : s.value_cents) / s.distance_km))} por km`;
  return [...wear, ["Distância estimada", km], ...(s.dedicated ? [["Carga dedicada", "Veículo só para esta carga"]] as [string, string][] : []), ["Agendamento", s.appointment ?? "Sem hora marcada"],
    // Em cargas antigas, sem o tipo de carga, vale o que foi mostrado na publicação.
    ...(s.load_kind ? [["Tipo de carga", `${loadKinds[s.load_kind]}, ${cargoOptions[s.cargo!].toLowerCase()}`], ...(s.floor_cents ? [["Piso mínimo da ANTT", `${money(s.floor_cents)}${daily ? " por dia" : ""}`]] : []),
      ["Pedágio", s.toll === "company" ? `Vale de ${money(s.toll_cents!)}, pago à parte pela empresa` : "Não há no trajeto"], ["Seguro da carga", s.insurance_by === "company" ? "Contratado pela empresa" : "Contratado pelo motorista. Informe a apólice antes de iniciar."]] as [string, string][] : []),
    ...(s.toll && !s.load_kind ? [["Combustível", fuelOptions[s.fuel!]], ["Pedágio", tollOptions[s.toll]], ["Descarga", unloadingOptions[s.unloading!]]] as [string, string][] : [["Valor fechado", closedPrice]] as [string, string][])];
}
