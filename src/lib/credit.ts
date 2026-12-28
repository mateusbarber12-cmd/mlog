export type CreditRequest = { id: string; code: number; company_id: string; amount_cents: number; due_on: string; method: "pix" | "boleto"; status: "open" | "waiting_payment" | "paid" | "cancelled"; instructions: string | null; cancel_reason: string | null; created_at: string };
export const creditStatus: Record<CreditRequest["status"], [string, string]> = {
  open: ["Aguardando dados de pagamento", "bg-amber-100 text-amber-950"], waiting_payment: ["Aguardando depósito", "bg-[#dfeaf5] text-[#0c2a46]"],
  paid: ["Depósito confirmado", "bg-green-100 text-green-950"], cancelled: ["Cancelado", "bg-red-100 text-red-950"],
};
