"use server";
// O navegador só faz o pedido. Saldo, etapa e permissão são conferidos nas funções do banco.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAccount, requireStaff } from "./auth";
import { dbError } from "./db-errors";
import { cnpj } from "./format";
import { firstError, moneyField, toCents, type FormState } from "./parse";
import { syncPartner, webhookToken } from "./partner";
import { balanceCents, ensureWebhook, LIVE, payTestCharge, ready, TEST, type Provider } from "./partner/asaas";
import { createClient } from "./supabase/server";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const optional = (f: FormData, k: string) => text(f, k) || null;
async function run(name: string, args: Record<string, unknown>, ok: string | ((data: unknown) => string)): Promise<FormState> {
  if (!(await getAccount())) redirect("/login");
  const { data, error } = await (await createClient()).rpc(name, args);
  if (error) return dbError(error);
  revalidatePath("/conta", "layout"); revalidatePath("/admin", "layout");
  return { ok: typeof ok === "string" ? ok : ok(data) };
}
const applied: Record<string, string> = { processed: "Simulação aplicada.", ignored: "Aviso repetido: nada mudou.", review: "O aviso não pôde ser aplicado e está nas divergências." };

// Empresa
export async function requestRefund(_: FormState, f: FormData): Promise<FormState> {
  const p = z.object({ amount: moneyField("Informe um valor válido.").refine((v) => v >= 100, "Informe pelo menos R$ 1,00."), key: z.uuid("Atualize a página e tente de novo.") }).safeParse({ amount: text(f, "amount"), key: text(f, "key") });
  return p.success ? run("request_refund", { p_amount_cents: p.data.amount, p_key: p.data.key }, "Pedido enviado.") : { error: firstError(p.error) };
}
export async function cancelRefund(_: FormState, f: FormData) { return run("cancel_refund", { p_id: text(f, "id") }, ""); }
export async function saveCompanyAccount(_: FormState, f: FormData) {
  const type = text(f, "pix_type"), raw = text(f, "pix_key");
  const key = type === "cnpj" ? raw.replace(/[^0-9a-z]/gi, "").toUpperCase() : type === "phone" ? raw.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "") : raw.toLowerCase();
  return run("save_company_account", { p_pix_type: type, p_pix_key: key }, "Conta salva. A Mlog confere antes do primeiro reembolso.");
}
export async function simulate(_: FormState, f: FormData): Promise<FormState> {
  const cents = text(f, "amount") ? toCents(text(f, "amount")) : null;
  if (text(f, "amount") && !cents) return { error: "Informe um valor válido." };
  return run("simulate_partner", { p_operation: text(f, "id"), p_outcome: text(f, "outcome"), p_amount_cents: cents }, (d) => applied[String(d)] ?? "");
}
/** Paga a cobrança de teste no Asaas, sem dinheiro. A linha só é encontrada se for da própria empresa (RLS). */
export async function payTestPix(_: FormState, f: FormData): Promise<FormState> {
  if (!(await getAccount())) redirect("/login");
  const { data: op } = await (await createClient()).from("partner_operations").select("partner_ref").eq("id", text(f, "id")).eq("provider", TEST).eq("kind", "deposit").eq("status", "processing").maybeSingle();
  if (!op?.partner_ref) return { error: "Este depósito já mudou. Atualize a página." };
  try { await payTestCharge(op.partner_ref); await syncPartner(); } catch (e) { console.error("pix de teste", (e as Error).message); return { error: "O Asaas não confirmou agora. Aguarde um minuto e atualize a página." }; }
  revalidatePath("/conta", "layout"); revalidatePath("/admin", "layout");
  return { ok: "Pagamento de teste enviado." };
}
export async function openDispute(_: FormState, f: FormData) { return run("open_dispute", { p_service: text(f, "id"), p_reason: text(f, "reason") }, "Contestação aberta."); }

// Equipe
export async function resolveDispute(_: FormState, f: FormData) { await requireStaff("admin", "operations"); return run("resolve_dispute", { p_service: text(f, "id"), p_outcome: text(f, "outcome"), p_note: text(f, "note") }, "Contestação resolvida."); }
export async function reviewRefund(_: FormState, f: FormData) { await requireStaff("admin", "finance"); return run("review_refund", { p_id: text(f, "id"), p_action: text(f, "action"), p_note: optional(f, "note") }, "Pedido atualizado."); }
export async function settleRefund(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff("admin", "finance");
  if (!z.iso.date().safeParse(text(f, "paid_on")).success) return { error: "Informe a data." };
  return run("settle_refund", { p_id: text(f, "id"), p_paid_on: text(f, "paid_on"), p_reference: text(f, "reference") }, "Reembolso registrado.");
}
export async function reviewCompanyAccount(_: FormState, f: FormData) { await requireStaff("admin", "finance"); return run("review_company_account", { p_id: text(f, "id"), p_approve: f.get("approve") === "true", p_note: optional(f, "note") }, "Conta analisada."); }
export async function revealCompanyAccount(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff("finance");
  const { data, error } = await (await createClient()).rpc("reveal_company_account", { p_id: text(f, "id") });
  if (error) return dbError(error);
  return data ? { ok: `${data.holder_name}, ${cnpj(data.document)}. Pix: ${data.pix_key}` } : { error: "Nenhuma conta informada." };
}
export async function retryOperation(_: FormState, f: FormData) { await requireStaff("admin", "finance"); return run("retry_operation", { p_operation: text(f, "id") }, "Nova tentativa registrada."); }
export async function reviewEvent(_: FormState, f: FormData) { await requireStaff("admin", "finance"); return run("review_partner_event", { p_event: text(f, "id"), p_accept: f.get("accept") === "true", p_note: text(f, "note") }, "Aviso resolvido."); }
export async function savePartner(_: FormState, f: FormData) { await requireStaff("admin"); return run("set_payment_settings", { p_partner: text(f, "partner"), p_manual: f.get("manual") === "on" }, "Configuração salva."); }
/** Confere a chave e liga os avisos do Asaas para este site. Devolve o motivo quando não dá. */
async function connect(p: Provider): Promise<string | null> {
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (!ready(p) || !site?.startsWith("https://")) return `A chave ${p === LIVE ? "da conta real" : "de teste"} do Asaas não está configurada no site.`;
  try { await balanceCents(p); await ensureWebhook(p, `${site.replace(/\/$/, "")}/api/parceiro/webhook${p === LIVE ? "?ambiente=real" : ""}`, webhookToken(p)); return null; } catch (e) { return `O Asaas não aceitou a ligação: ${(e as Error).message}.`; }
}
export async function setTestPartner(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff("admin");
  const on = f.get("on") === "true", why = on ? await connect(TEST) : null;
  return why ? { error: why } : run("set_test_partner", { p_on: on }, on ? "Asaas de teste ligado." : "Asaas de teste desligado.");
}
export async function activateLive(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff("admin");
  const marks = ["partner_ok", "lawyer_ok", "accountant_ok"].map((k) => f.get(k) === "on");
  if (marks.includes(false)) return { error: "Marque as três confirmações." };
  const why = await connect(LIVE);
  return why ? { error: why } : run("activate_live_partner", { p_partner_ok: marks[0], p_lawyer_ok: marks[1], p_accountant_ok: marks[2] }, "Dinheiro real ligado.");
}
export async function saveLiveLimits(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff("admin");
  const max = toCents(text(f, "max"));
  return max === null ? { error: "Informe um valor válido." } : run("set_live_limits", { p_paused: f.get("paused") === "on", p_max_cents: max, p_carrier: f.get("carrier") === "on" }, "Limites salvos.");
}
/** Piloto: dinheiro real só para as empresas escolhidas, com limite no total. */
export async function startPilot(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff("admin");
  const max = toCents(text(f, "max")), total = toCents(text(f, "total"));
  if (max === null || total === null) return { error: "Informe valores válidos." };
  if (!text(f, "company")) return { error: "Escolha a empresa." };
  if (f.get("ack") !== "on") return { error: "Confirme que a Mlog assume o piloto." };
  const why = await connect(LIVE);
  return why ? { error: why } : run("start_pilot", { p_company: text(f, "company"), p_max_cents: max, p_total_cents: total, p_carrier: f.get("carrier") === "on", p_ack: true }, "Piloto ligado.");
}
export async function savePilotLimits(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff("admin");
  const max = toCents(text(f, "max")), total = toCents(text(f, "total"));
  return max === null || total === null ? { error: "Informe valores válidos." } : run("set_pilot_limits", { p_paused: f.get("paused") === "on", p_max_cents: max, p_total_cents: total, p_carrier: f.get("carrier") === "on" }, "Limites salvos.");
}
export async function setPilotCompany(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff("admin");
  const on = f.get("on") === "true";
  return run("set_pilot_company", { p_company: text(f, "company"), p_on: on }, on ? "Empresa incluída." : "Empresa retirada.");
}
/** Compara o saldo do Asaas com o histórico da plataforma, sem digitar nada. */
export async function checkWithPartner(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff("admin", "finance");
  const test = f.get("simulated") === "true";
  let cents: number;
  try { cents = await balanceCents(test ? TEST : LIVE); } catch (e) { return { error: `Não consegui ler o saldo: ${(e as Error).message}.` }; }
  return run("record_balance_check", { p_simulated: test, p_partner_cents: cents, p_note: "Lido direto no Asaas" }, (d) => (d ? "Saldo lido. Há diferença: veja abaixo." : "Saldo lido: os valores batem."));
}
/** A empresa pagou e quer ver o saldo agora, sem esperar a rotina de um minuto. */
export async function refreshPix(): Promise<FormState> {
  if (!(await getAccount())) redirect("/login");
  try { await syncPartner(); } catch (e) { console.error("parceiro", (e as Error).message); return { error: "Não consegui conferir agora. Tente em um minuto." }; }
  revalidatePath("/conta", "layout");
  return { ok: "Conferido. Se o pagamento já caiu, o saldo aparece acima." };
}
export async function setTestAccount(_: FormState, f: FormData) { await requireStaff("admin"); return run("set_test_account", { p_company: optional(f, "company"), p_professional: optional(f, "professional"), p_test: f.get("test") === "true" }, "Conta atualizada."); }
export async function checkBalance(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff("admin", "finance");
  const cents = toCents(text(f, "amount"));
  if (cents === null) return { error: "Informe um valor válido." };
  return run("record_balance_check", { p_simulated: f.get("simulated") === "true", p_partner_cents: cents, p_note: optional(f, "note") }, (d) => (d ? "Conferência salva com diferença." : "Conferência salva: os saldos batem."));
}
