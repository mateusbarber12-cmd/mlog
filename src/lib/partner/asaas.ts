import "server-only";

/** Cliente do Asaas. Hoje só aceita chave do ambiente de TESTE ($aact_hmlg_): chave de produção é recusada de propósito. */
export const PROVIDER = "asaas-teste";
const BASE = "https://api-sandbox.asaas.com/v3/";
/** Empresa e chave Pix fictícias. Nenhum dado de cadastro da Mlog vai para o ambiente de teste. */
const TEST_CUSTOMER = { name: "Empresa de teste Mlog", cpfCnpj: "11222333000181" };
const TEST_PIX = { pixAddressKey: "cliente-a00001@pix.bcb.gov.br", pixAddressKeyType: "EMAIL" };

export const asaasReady = () => !!process.env.ASAAS_API_KEY?.startsWith("$aact_hmlg_") && !!process.env.PARTNER_WEBHOOK_KEY;
/** `refused`: o Asaas analisou e recusou. Nos outros erros não se sabe se o pedido chegou. */
export class AsaasError extends Error { constructor(message: string, public refused: boolean) { super(message); } }

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (!asaasReady()) throw new AsaasError("Asaas não configurado", false);
  let r: Response;
  try {
    r = await fetch(BASE + path, { method, headers: { access_token: process.env.ASAAS_API_KEY!, "User-Agent": "Mlog", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined, cache: "no-store", signal: AbortSignal.timeout(10_000) });
  } catch { throw new AsaasError("O Asaas não respondeu", false); }
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new AsaasError(String(data?.errors?.[0]?.description ?? `Erro ${r.status}`).slice(0, 300), [400, 403, 404, 422].includes(r.status));
  return data as T;
}

type Payment = { id: string; status: string; value: number; deleted: boolean; externalReference: string | null };
type Transfer = { id: string; status: string; value: number; failReason: string | null; authorized: boolean; externalReference: string | null };
type List<T> = { data: T[] };
export type Outcome = { event_id: string; operation_id: string; outcome: "succeeded" | "failed" | "returned"; amount_cents: number; external_id: string; detail: string | null };

const reference = (id: string, attempt: number) => `${id}:${attempt}`;
const operationOf = (ref: string | null) => /^([0-9a-f-]{36}):\d+$/.exec(ref ?? "")?.[1] ?? null;
const reais = (cents: number) => cents / 100;

export async function createCharge(id: string, attempt: number, cents: number, dueOn: string, retry: boolean) {
  const ref = reference(id, attempt);
  let p = retry ? (await call<List<Payment>>("GET", `payments?externalReference=${ref}&limit=1`)).data[0] : undefined;
  if (!p) {
    const found = (await call<List<{ id: string }>>("GET", `customers?cpfCnpj=${TEST_CUSTOMER.cpfCnpj}&limit=1`)).data[0];
    const customer = found ?? await call<{ id: string }>("POST", "customers", { ...TEST_CUSTOMER, notificationDisabled: true });
    p = await call<Payment>("POST", "payments", { customer: customer.id, billingType: "PIX", value: reais(cents), dueDate: dueOn, description: "Saldo Mlog", externalReference: ref });
  }
  return { ref: p.id, pix_code: (await call<{ payload: string }>("GET", `payments/${p.id}/pixQrCode`)).payload };
}
export async function createTransfer(id: string, attempt: number, cents: number, description: string, retry: boolean) {
  const ref = reference(id, attempt);
  // Sem isso, uma resposta perdida poderia virar pagamento em dobro.
  const sent = retry ? (await call<List<Transfer>>("GET", "transfers?limit=100")).data.find((t) => t.externalReference === ref) : undefined;
  return { ref: (sent ?? await call<Transfer>("POST", "transfers", { value: reais(cents), ...TEST_PIX, operationType: "PIX", description, externalReference: ref })).id };
}

/** Situação atual no Asaas. Devolve null enquanto não há resultado final. */
export async function outcomeOf(kind: "payment" | "transfer", id: string): Promise<Outcome | null> {
  if (!/^[\w-]{5,80}$/.test(id)) return null;
  const x = await call<Payment & Transfer>("GET", `${kind}s/${id}`), operation = operationOf(x.externalReference);
  if (!operation) return null;
  const outcome = kind === "payment" ? (x.deleted ? "failed" : x.status === "RECEIVED" ? "succeeded" : x.status === "REFUNDED" ? "returned" : null)
    : x.status === "DONE" ? "succeeded" : x.status === "FAILED" || x.status === "CANCELLED" ? "failed" : null;
  if (!outcome) return null;
  // O mesmo resultado tem sempre o mesmo identificador, venha do aviso ou da consulta: o banco ignora a repetição.
  return { event_id: `${x.id}:${outcome}`, operation_id: operation, outcome, amount_cents: Math.round(x.value * 100), external_id: x.id, detail: outcome === "failed" ? (x.failReason ?? "O Asaas não concluiu a operação.") : null };
}

export const payTestCharge = (id: string) => call("POST", `sandbox/payment/${id}/confirm`);
export const balanceCents = async () => Math.round((await call<{ balance: number }>("GET", "finance/balance")).balance * 100);

const EVENTS = ["PAYMENT_RECEIVED", "PAYMENT_DELETED", "PAYMENT_REFUNDED", "TRANSFER_DONE", "TRANSFER_FAILED", "TRANSFER_CANCELLED"];
/** Liga os avisos automáticos do Asaas para este site, se ainda não estiverem ligados. */
export async function ensureWebhook(url: string, authToken: string) {
  const list = (await call<List<{ id: string; url: string; enabled: boolean; interrupted: boolean }>>("GET", "webhooks?limit=100")).data, found = list.find((w) => w.url === url);
  const settings = { name: "Mlog", url, email: "avisos@mlogsolucoes.com.br", enabled: true, interrupted: false, authToken, events: EVENTS };
  if (!found) await call("POST", "webhooks", { ...settings, apiVersion: 3, sendType: "NON_SEQUENTIALLY" });
  else if (!found.enabled || found.interrupted) await call("PUT", `webhooks/${found.id}`, settings);
}
