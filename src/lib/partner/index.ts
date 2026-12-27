import "server-only";

/**
 * Camada do parceiro financeiro. Nenhum parceiro está ligado: `partner()` devolve null e nada é enviado nem recebido.
 * Para ligar um, implemente este contrato, valide no ambiente de homologação dele e siga docs/carteira.md.
 */
export type PartnerEvent = {
  /** Identificador do aviso no parceiro. O banco ignora repetidos. */
  event_id: string;
  /** Id da nossa operação, enviado ao parceiro como chave de idempotência. */
  operation_id: string;
  outcome: "succeeded" | "failed" | "returned";
  amount_cents: number;
  external_id: string;
  detail?: string;
};
export type PartnerRequest = { operation_id: string; amount_cents: number; description: string; pix_key?: string; document?: string; holder?: string };
export interface FinancialPartner {
  name: string;
  /** Cobrança Pix para a empresa depositar. */
  createDeposit(r: PartnerRequest): Promise<{ external_id: string; copy_paste: string; expires_at: string }>;
  /** Pagamento ao motorista. A confirmação chega pelo webhook, nunca pela resposta. */
  createPayout(r: PartnerRequest): Promise<{ external_id: string }>;
  createRefund(r: PartnerRequest): Promise<{ external_id: string }>;
  balanceCents(): Promise<number>;
  /** Confere a assinatura do parceiro sobre o corpo original e traduz o aviso. Devolve null se a assinatura não conferir. */
  readWebhook(body: string, headers: Headers): Promise<PartnerEvent | null>;
}
export const partner = (): FinancialPartner | null => null;
