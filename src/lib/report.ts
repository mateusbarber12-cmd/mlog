import { createClient } from "./supabase/server";

export type Group = { name: string; services: number; gross_cents: number; fee_cents: number; net_cents: number };
export type Report = { services: number; gross_cents: number; fee_cents: number; net_cents: number; cancelled: number; penalty_mlog_cents: number; penalty_professional_cents: number; deposits_cents: number; refunds_cents: number; payouts_cents: number | null; groups: Partial<Record<"company" | "professional" | "modality" | "city", Group[]>> };
export const groupNames = { company: "Empresa", professional: "Profissional", modality: "Modalidade", city: "Cidade de início" } as const;

export async function loadReport(from: string, to: string, companyId: string | null) {
  const { data, error } = await (await createClient()).rpc("report", { p_from: from, p_to: to, p_company: companyId });
  if (error) throw error;
  return data as Report;
}
/** Linhas do resumo, iguais na tela e nos arquivos. */
export const summary = (r: Report, company: boolean): [string, number][] => [
  ["Total dos serviços", r.gross_cents], ["Taxa MLOG", r.fee_cents], ["Valor dos prestadores", r.net_cents], ["Depósitos", r.deposits_cents], ["Devoluções", r.refunds_cents],
  ...(company ? [["Multas por cancelamento", r.penalty_mlog_cents + r.penalty_professional_cents]] : [["Repasses", r.payouts_cents ?? 0], ["Multas para a MLOG", r.penalty_mlog_cents], ["Multas para profissionais", r.penalty_professional_cents]]) as [string, number][],
];
