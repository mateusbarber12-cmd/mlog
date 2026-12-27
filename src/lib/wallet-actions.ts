"use server";
// O navegador só faz o pedido. Saldo, etapa e permissão são conferidos nas funções do banco.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAccount, requireStaff } from "./auth";
import { dbError } from "./db-errors";
import { cnpj } from "./format";
import { firstError, moneyField, toCents, type FormState } from "./parse";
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
export async function setTestAccount(_: FormState, f: FormData) { await requireStaff("admin"); return run("set_test_account", { p_company: optional(f, "company"), p_professional: optional(f, "professional"), p_test: f.get("test") === "true" }, "Conta atualizada."); }
export async function checkBalance(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff("admin", "finance");
  const cents = toCents(text(f, "amount"));
  if (cents === null) return { error: "Informe um valor válido." };
  return run("record_balance_check", { p_simulated: f.get("simulated") === "true", p_partner_cents: cents, p_note: optional(f, "note") }, (d) => (d ? "Conferência salva com diferença." : "Conferência salva: os saldos batem."));
}
