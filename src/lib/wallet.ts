export type Wallet = { available: number; reserved: number; refunding: number; deposited: number; refunded: number; used: number; paying: number; test: boolean; mode: "simulation" | "live" | "manual" | "blocked" };
export type Operation = { id: string; code: number; provider: string; pix_code?: string | null; slip_code?: string | null; slip_url?: string | null; kind: "deposit" | "payout" | "refund"; environment: "simulation" | "live"; status: "pending" | "processing" | "succeeded" | "failed" | "cancelled"; amount_cents: number; attempts: number; last_error: string | null; service_id: string | null; created_at: string };
export type RefundStatus = "requested" | "under_review" | "approved" | "processing" | "refunded" | "declined" | "cancelled";
export type Refund = { id: string; code: number; company_id: string; amount_cents: number; status: RefundStatus; account_id: string | null; destination: string; note: string | null; created_at: string; refund_history: { status: RefundStatus; note: string | null; changed_at: string }[] };
export type CompanyAccount = { id: string; company_id: string; holder_name: string; pix_type: string; masked: string; status: "pending" | "approved" | "rejected"; review_note: string | null };
export type ServiceMoney = { stage: string; confirm_by: string | null; test: boolean; dispute: { reason: string; at: string; resolution: string | null; note: string | null } | null; operation: { id: string; code: number; status: Operation["status"]; error: string | null; environment: string; provider: string; finance: boolean } | null };

const wait = "bg-amber-100 text-amber-950", go = "bg-[#dfeaf5] text-[#0c2a46]", good = "bg-green-100 text-green-950", bad = "bg-red-100 text-red-950", off = "bg-[#ececee] text-ink";
export const refundStatus: Record<RefundStatus, [string, string]> = {
  requested: ["Solicitado", wait], under_review: ["Em análise", wait], approved: ["Aprovado", go], processing: ["Em processamento", go], refunded: ["Reembolsado", good], declined: ["Recusado", bad], cancelled: ["Cancelado", off],
};
export const operationStatus: Record<Operation["status"], [string, string]> = { pending: ["Aguardando envio", wait], processing: ["Em processamento", go], succeeded: ["Concluída", good], failed: ["Falhou", bad], cancelled: ["Cancelada", off] };
export const operationKind: Record<Operation["kind"], string> = { deposit: "Depósito", payout: "Pagamento ao motorista", refund: "Reembolso" };
/** Situação do dinheiro de cada serviço, separada da etapa do transporte. */
export const moneyStages: Record<string, [string, string]> = {
  awaiting_hire: ["Aguardando contratação", off], reserved: ["Valor reservado", go], in_transit: ["Transporte em andamento", go], proof_sent: ["Comprovante enviado", wait], awaiting_company: ["Aguardando confirmação da empresa", wait],
  confirmed: ["Confirmado, aguardando liberação", go], payment_requested: ["Pagamento solicitado", go], payment_done: ["Pagamento concluído", good], contested: ["Operação em contestação", bad], cancelled: ["Operação cancelada", off], reserve_released: ["Reserva liberada", off],
};
export const pixTypes = [{ value: "cnpj", label: "CNPJ da empresa" }, { value: "email", label: "E-mail" }, { value: "phone", label: "Celular" }, { value: "random", label: "Chave aleatória" }];
export const eventErrors: Record<string, string> = {
  amount_mismatch: "Valor diferente do pedido", operation_cancelled: "O pedido já tinha sido cancelado", unknown_operation: "Operação não encontrada", already_settled: "Segunda confirmação com outro identificador", late_failure: "Aviso fora de ordem", unknown_outcome: "Aviso desconhecido",
};
