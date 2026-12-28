import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { asaasReady, AsaasError, createCharge, createTransfer, outcomeOf, PROVIDER, type Outcome } from "./asaas";

/**
 * Camada do parceiro financeiro. O banco decide o que enviar e só ele lança dinheiro; aqui o pedido é entregue ao parceiro
 * e o resultado volta assinado. Veja docs/carteira.md.
 */
type ToSend = { id: string; kind: "deposit" | "payout" | "refund"; code: number; amount_cents: number; attempt: number; retry: boolean; due_on: string | null };
type ToCheck = { id: string; kind: ToSend["kind"]; ref: string };

async function signed(name: string, body: Record<string, unknown>) {
  const p_body = JSON.stringify({ ...body, provider: PROVIDER, sent_at: new Date().toISOString() });
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data, error } = await db.rpc(name, { p_body, p_signature: createHmac("sha256", process.env.PARTNER_WEBHOOK_KEY!).update(p_body).digest("hex") });
  if (error) throw new Error(`${name} ${error.code}`);
  return data;
}
export const applyOutcome = (o: Outcome) => signed("receive_partner_event", o);

/** Senha que o Asaas repete em cada aviso. Sai da nossa chave, então não precisa ser guardada em outro lugar. */
export const webhookToken = () => createHmac("sha256", process.env.PARTNER_WEBHOOK_KEY!).update("asaas-webhook").digest("hex");
export function validToken(given: string | null) {
  const a = Buffer.from(given ?? ""), b = Buffer.from(webhookToken());
  return a.length === b.length && timingSafeEqual(a, b);
}

async function send(o: ToSend) {
  try {
    const r = o.kind === "deposit" ? await createCharge(o.id, o.attempt, o.amount_cents, o.due_on!, o.retry) : await createTransfer(o.id, o.attempt, o.amount_cents, o.kind === "payout" ? "Servico Mlog" : "Reembolso Mlog", o.retry);
    await signed("partner_operation_sent", { operation_id: o.id, attempt: o.attempt, ...r });
  } catch (e) {
    // Recusa clara encerra a tentativa. Falta de resposta deixa na fila: a próxima vez procura o pedido antes de criar outro.
    if (e instanceof AsaasError && e.refused) await applyRefusal(o, e.message);
    else console.error("parceiro, envio", o.code, (e as Error).message);
  }
}
const applyRefusal = (o: ToSend, detail: string) => signed("partner_operation_refused", { operation_id: o.id, attempt: o.attempt, event_id: `${o.id}:${o.attempt}:recusa`, amount_cents: o.amount_cents, detail });
async function check(o: ToCheck) {
  try {
    const r = await outcomeOf(o.kind === "deposit" ? "payment" : "transfer", o.ref);
    if (r) await applyOutcome(r); else await signed("partner_operation_checked", { operation_id: o.id });
  } catch (e) { console.error("parceiro, consulta", (e as Error).message); }
}
/** Envia o que está na fila e confere o que está em andamento. Devolve null quando não há parceiro configurado. */
export async function syncPartner(): Promise<true | null> {
  if (!asaasReady()) return null;
  const { send: list, check: open } = (await signed("claim_partner_operations", {})) as { send: ToSend[]; check: ToCheck[] };
  await Promise.all([...list.map(send), ...open.map(check)]);
  return true;
}
