import { dateTime } from "./format";

export type ServiceContract = { code: number; body: string } & ({ accepted_at: null } | { accepted_at: string; hash: string; plate: string | null; published_at: string; applied_at: string | null; chosen_at: string | null; signer: string; by_mlog: boolean });
/** Registro que acompanha o contrato: quem fez o quê e quando. */
export function contractRecord(c: ServiceContract): [string, string][] {
  if (!c.accepted_at) return [];
  return [["Oferta publicada", dateTime(c.published_at)], ...(c.applied_at ? [["Candidatura ou convite", dateTime(c.applied_at)]] : []), ...(c.chosen_at ? [["Profissional escolhido", dateTime(c.chosen_at)]] : []),
    [c.by_mlog ? "Aceite registrado pela Mlog a pedido do profissional" : "Lido e aceito", `${c.signer}, em ${dateTime(c.accepted_at)}`], ...(c.plate ? [["Veículo", c.plate]] : []), ["Código do texto", c.hash]] as [string, string][];
}
