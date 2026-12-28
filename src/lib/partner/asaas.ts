import "server-only";
import { signed, unseal } from "./signed";

/**
 * Cliente do Asaas, com dois ambientes que não se misturam. Cada um só aceita a própria chave:
 * teste ($aact_hmlg_, sem dinheiro) e real ($aact_prod_). O banco diz qual operação vai para qual.
 */
export type Provider = "asaas-teste" | "asaas";
export const TEST: Provider = "asaas-teste", LIVE: Provider = "asaas";
const ENVS = {
  "asaas-teste": { base: "https://api-sandbox.asaas.com/v3/", prefix: "$aact_hmlg_" },
  asaas: { base: "https://api.asaas.com/v3/", prefix: "$aact_prod_" },
};
/** Empresa e chave Pix fictícias. Nenhum dado de cadastro da Mlog vai para o ambiente de teste. */
const TEST_CUSTOMER = { name: "Empresa de teste Mlog", cnpj: "11222333000181" };
const TEST_PIX = { pixAddressKey: "cliente-a00001@pix.bcb.gov.br", pixAddressKeyType: "EMAIL" };
const PIX_TYPES: Record<string, string> = { cpf: "CPF", cnpj: "CNPJ", email: "EMAIL", phone: "PHONE", random: "EVP" };

/** A chave real vem da Vercel ou do painel, onde fica cifrada. Guardada em memória por um minuto. */
let live: { key: string; until: number } | null = null;
async function keyOf(p: Provider): Promise<string | null> {
  if (!process.env.PARTNER_WEBHOOK_KEY) return null;
  let key = p === LIVE ? process.env.ASAAS_LIVE_KEY : process.env.ASAAS_API_KEY;
  if (p === LIVE && !key) {
    if (live && live.until > Date.now()) return live.key;
    const sealed = await signed(LIVE, "partner_key", { purpose: "key" }).catch(() => null);
    try { key = sealed ? unseal(sealed) : undefined; } catch { key = undefined; }
    live = key ? { key, until: Date.now() + 60_000 } : null;
  }
  return key?.startsWith(ENVS[p].prefix) ? key : null;
}
export const forgetKey = () => { live = null; };
export const ready = async (p: Provider) => !!(await keyOf(p));
/** `refused`: o Asaas analisou e recusou. Nos outros erros não se sabe se o pedido chegou. */
export class AsaasError extends Error { constructor(message: string, public refused: boolean) { super(message); } }

async function call<T>(p: Provider, method: string, path: string, body?: unknown, given?: string): Promise<T> {
  const key = given ?? await keyOf(p);
  if (!key) throw new AsaasError("Asaas não configurado", false);
  let r: Response;
  try {
    r = await fetch(ENVS[p].base + path, { method, headers: { access_token: key, "User-Agent": "Mlog", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined, cache: "no-store", signal: AbortSignal.timeout(10_000) });
  } catch { throw new AsaasError("O Asaas não respondeu", false); }
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new AsaasError(String(data?.errors?.[0]?.description ?? `Erro ${r.status}`).slice(0, 300), [400, 403, 404, 422].includes(r.status));
  return data as T;
}

type Payment = { id: string; status: string; value: number; deleted: boolean; bankSlipUrl: string | null; externalReference: string | null };
type Transfer = { id: string; status: string; value: number; failReason: string | null; externalReference: string | null };
type List<T> = { data: T[] };
export type Outcome = { event_id: string; operation_id: string; outcome: "succeeded" | "failed" | "returned"; amount_cents: number; external_id: string; detail: string | null };
export type Payer = { name: string; cnpj: string };
export type PixKey = { type: string | null; key: string | null };

const reference = (id: string, attempt: number) => `${id}:${attempt}`;
const operationOf = (ref: string | null) => /^([0-9a-f-]{36}):\d+$/.exec(ref ?? "")?.[1] ?? null;
const reais = (cents: number) => cents / 100;

export async function createCharge(p: Provider, o: { id: string; attempt: number; cents: number; dueOn: string; method: "pix" | "boleto"; retry: boolean; payer: Payer | null }) {
  const ref = reference(o.id, o.attempt), who = p === LIVE ? o.payer : TEST_CUSTOMER;
  if (!who?.cnpj) throw new AsaasError("Falta o CNPJ da empresa", true);
  let c = o.retry ? (await call<List<Payment>>(p, "GET", `payments?externalReference=${ref}&limit=1`)).data[0] : undefined;
  if (!c) {
    const found = (await call<List<{ id: string }>>(p, "GET", `customers?cpfCnpj=${encodeURIComponent(who.cnpj)}&limit=1`)).data[0];
    const customer = found ?? await call<{ id: string }>(p, "POST", "customers", { name: who.name, cpfCnpj: who.cnpj, notificationDisabled: true });
    c = await call<Payment>(p, "POST", "payments", { customer: customer.id, billingType: o.method === "boleto" ? "BOLETO" : "PIX", value: reais(o.cents), dueDate: o.dueOn, description: "Saldo Mlog", externalReference: ref });
  }
  // A cobrança já existe: se só o QR Code ou a linha digitável falhar, não é recusa. A próxima tentativa encontra a mesma cobrança.
  try {
    if (o.method === "boleto") return { ref: c.id, slip_url: c.bankSlipUrl, slip_code: (await call<{ identificationField: string }>(p, "GET", `payments/${c.id}/identificationField`)).identificationField };
    return { ref: c.id, pix_code: (await call<{ payload: string }>(p, "GET", `payments/${c.id}/pixQrCode`)).payload };
  } catch (e) { throw new AsaasError((e as Error).message, false); }
}
export async function createTransfer(p: Provider, o: { id: string; attempt: number; cents: number; description: string; retry: boolean; pix: PixKey | null }) {
  const ref = reference(o.id, o.attempt), type = PIX_TYPES[o.pix?.type ?? ""];
  if (p === LIVE && (!type || !o.pix?.key)) throw new AsaasError("Falta a chave Pix de quem vai receber", true);
  // Sem isso, uma resposta perdida poderia virar pagamento em dobro.
  const sent = o.retry ? (await call<List<Transfer>>(p, "GET", "transfers?limit=100")).data.find((t) => t.externalReference === ref) : undefined;
  const to = p === LIVE ? { pixAddressKey: o.pix!.key, pixAddressKeyType: type } : TEST_PIX;
  return { ref: (sent ?? await call<Transfer>(p, "POST", "transfers", { value: reais(o.cents), ...to, operationType: "PIX", description: o.description, externalReference: ref })).id };
}
/** Apaga a cobrança de um pedido cancelado. Se já foi paga, o Asaas recusa e o pagamento segue para conferência. */
export const deleteCharge = (p: Provider, id: string) => call(p, "DELETE", `payments/${id}`);

/** Situação atual no Asaas. Devolve null enquanto não há resultado final. */
export async function outcomeOf(p: Provider, kind: "payment" | "transfer", id: string): Promise<Outcome | null> {
  if (!/^[\w-]{5,80}$/.test(id)) return null;
  const x = await call<Payment & Transfer>(p, "GET", `${kind}s/${id}`), operation = operationOf(x.externalReference);
  if (!operation) return null;
  const outcome = kind === "payment" ? (x.deleted ? "failed" : x.status === "RECEIVED" ? "succeeded" : x.status === "REFUNDED" ? "returned" : null)
    : x.status === "DONE" ? "succeeded" : x.status === "FAILED" || x.status === "CANCELLED" ? "failed" : null;
  if (!outcome) return null;
  // O mesmo resultado tem sempre o mesmo identificador, venha do aviso ou da consulta: o banco ignora a repetição.
  return { event_id: `${x.id}:${outcome}`, operation_id: operation, outcome, amount_cents: Math.round(x.value * 100), external_id: x.id, detail: outcome === "failed" ? (x.failReason ?? "O Asaas não concluiu a operação.") : null };
}

/** Só existe no ambiente de teste. */
export const payTestCharge = (id: string) => call(TEST, "POST", `sandbox/payment/${id}/confirm`);
export const balanceCents = async (p: Provider, key?: string) => Math.round((await call<{ balance: number }>(p, "GET", "finance/balance", undefined, key)).balance * 100);

const EVENTS = ["PAYMENT_RECEIVED", "PAYMENT_DELETED", "PAYMENT_REFUNDED", "TRANSFER_DONE", "TRANSFER_FAILED", "TRANSFER_CANCELLED"];
/** Liga os avisos automáticos do Asaas para este site, se ainda não estiverem ligados. */
export async function ensureWebhook(p: Provider, url: string, authToken: string) {
  const list = (await call<List<{ id: string; url: string; enabled: boolean; interrupted: boolean }>>(p, "GET", "webhooks?limit=100")).data, found = list.find((w) => w.url === url);
  const settings = { name: "Mlog", url, email: "avisos@mlogsolucoes.com.br", enabled: true, interrupted: false, authToken, events: EVENTS };
  if (!found) await call(p, "POST", "webhooks", { ...settings, apiVersion: 3, sendType: "NON_SEQUENTIALLY" });
  else if (!found.enabled || found.interrupted) await call(p, "PUT", `webhooks/${found.id}`, settings);
}
