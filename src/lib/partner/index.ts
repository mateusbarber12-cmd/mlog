import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { AsaasError, createCharge, createTransfer, deleteCharge, LIVE, outcomeOf, ready, TEST, type Outcome, type Payer, type PixKey, type Provider } from "./asaas";

/**
 * Camada do parceiro financeiro. O banco decide o que enviar e só ele lança dinheiro; aqui o pedido é entregue ao parceiro
 * e o resultado volta assinado. Veja docs/carteira.md.
 */
type ToSend = { id: string; kind: "deposit" | "payout" | "refund"; code: number; amount_cents: number; attempt: number; retry: boolean; due_on: string | null; method: "pix" | "boleto" | null; payer: Payer | null; pix: PixKey | null };
type ToCheck = { id: string; kind: ToSend["kind"]; ref: string };
type Claim = { send: ToSend[]; check: ToCheck[]; drop: { id: string; ref: string }[] };

async function signed(p: Provider, name: string, body: Record<string, unknown>) {
  const p_body = JSON.stringify({ ...body, provider: p, sent_at: new Date().toISOString() });
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data, error } = await db.rpc(name, { p_body, p_signature: createHmac("sha256", process.env.PARTNER_WEBHOOK_KEY!).update(p_body).digest("hex") });
  if (error) throw new Error(`${name} ${error.code}`);
  return data;
}
export const applyOutcome = (p: Provider, o: Outcome) => signed(p, "receive_partner_event", o);

/** Senha que o Asaas repete em cada aviso. Sai da nossa chave, então não precisa ser guardada em outro lugar. */
export const webhookToken = (p: Provider) => createHmac("sha256", process.env.PARTNER_WEBHOOK_KEY!).update(p === LIVE ? "asaas-webhook-real" : "asaas-webhook").digest("hex");
export function validToken(p: Provider, given: string | null) {
  const a = Buffer.from(given ?? ""), b = Buffer.from(webhookToken(p));
  return a.length === b.length && timingSafeEqual(a, b);
}

async function send(p: Provider, o: ToSend) {
  const base = { id: o.id, attempt: o.attempt, cents: o.amount_cents, retry: o.retry };
  try {
    const r = o.kind === "deposit" ? await createCharge(p, { ...base, dueOn: o.due_on!, method: o.method ?? "pix", payer: o.payer }) : await createTransfer(p, { ...base, pix: o.pix, description: o.kind === "payout" ? `Servico Mlog ${o.code}` : `Reembolso Mlog ${o.code}` });
    await signed(p, "partner_operation_sent", { operation_id: o.id, attempt: o.attempt, ...r });
  } catch (e) {
    // Recusa clara encerra a tentativa. Falta de resposta deixa na fila: a próxima vez procura o pedido antes de criar outro.
    if (e instanceof AsaasError && e.refused) await signed(p, "partner_operation_refused", { operation_id: o.id, attempt: o.attempt, event_id: `${o.id}:${o.attempt}:recusa`, amount_cents: o.amount_cents, detail: e.message });
    else console.error("parceiro, envio", o.code, (e as Error).message);
  }
}
async function check(p: Provider, o: ToCheck) {
  try {
    const r = await outcomeOf(p, o.kind === "deposit" ? "payment" : "transfer", o.ref);
    if (r) await applyOutcome(p, r); else await signed(p, "partner_operation_checked", { operation_id: o.id });
  } catch (e) { console.error("parceiro, consulta", (e as Error).message); }
}
async function drop(p: Provider, o: Claim["drop"][number]) {
  try {
    const r = await outcomeOf(p, "payment", o.ref);
    if (r?.outcome === "succeeded") await applyOutcome(p, r); // pagou depois de cancelar: vai para as divergências
    else if (!r) await deleteCharge(p, o.ref);
    await signed(p, "partner_operation_dropped", { operation_id: o.id });
  } catch (e) { console.error("parceiro, cancelamento", (e as Error).message); }
}
async function sync(p: Provider) {
  const c = (await signed(p, "claim_partner_operations", {})) as Claim;
  await Promise.all([...c.send.map((o) => send(p, o)), ...c.check.map((o) => check(p, o)), ...c.drop.map((o) => drop(p, o))]);
}
/** Envia o que está na fila e confere o que está em andamento, em cada ambiente configurado. Devolve null quando não há nenhum. */
export async function syncPartner(): Promise<true | null> {
  const on = [TEST, LIVE].filter(ready);
  if (!on.length) return null;
  // Um ambiente com problema não para o outro.
  const bad = (await Promise.allSettled(on.map(sync))).filter((r) => r.status === "rejected");
  if (bad.length) throw bad[0].reason;
  return true;
}
