/** Consulta na gerenciadora de risco: resultados e situação da mais recente. */
export const riskResults: Record<string, string> = { adequate: "Adequado", incomplete: "Dados insuficientes", divergent: "Divergente" };
export type RiskCheck = { id: string; provider: string; result: string; protocol: string; checked_on: string; expires_on: string | null; note: string | null; created_at: string };

export function riskState(checks: Pick<RiskCheck, "result" | "expires_on" | "created_at">[], today: string) {
  const last = [...checks].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  if (!last) return "missing";
  if (last.result !== "adequate") return "attention";
  return last.expires_on! < today ? "expired" : "ok";
}
export const riskStates = { missing: "Sem consulta", attention: "Precisa de atenção", expired: "Consulta vencida", ok: "Em dia" };
