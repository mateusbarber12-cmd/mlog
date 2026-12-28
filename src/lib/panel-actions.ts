"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "./auth";
import { drafts } from "./contract-draft";
import { dbError } from "./db-errors";
import { firstError, moneyField, type FormState } from "./parse";
import { syncPartner } from "./partner";
import { createClient } from "./supabase/server";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const amount = moneyField("Informe um valor válido.").refine((v) => v >= 100, "Informe pelo menos R$ 1,00.");
async function run(name: string, args: Record<string, unknown>, ok: string): Promise<FormState> {
  const { error } = await (await createClient()).rpc(name, args);
  if (error) return dbError(error);
  revalidatePath("/conta", "layout"); revalidatePath("/admin", "layout");
  return { ok };
}

export async function saveContact(_: FormState, f: FormData) {
  return run("save_contact", { p_name: text(f, "full_name"), p_phone: text(f, "phone").replace(/^\+?55(?=\D*\d{2}\D*\d{4,5}\D*\d{4}$)/, ""), p_area: text(f, "area"), p_job: text(f, "job"), p_email_alerts: f.get("email_alerts") === "1", p_whatsapp: f.get("whatsapp") === "1" }, "Dados salvos.");
}
export async function requestCredit(_: FormState, f: FormData): Promise<FormState> {
  const p = z.object({ amount, due_on: z.iso.date("Informe a data."), method: z.enum(["pix", "boleto"], "Escolha Pix ou boleto.") }).safeParse({ amount: text(f, "amount"), due_on: text(f, "due_on"), method: text(f, "method") || "pix" });
  if (!p.success) return { error: firstError(p.error) };
  const r = await run("request_credit", { p_amount_cents: p.data.amount, p_due_on: p.data.due_on, p_method: p.data.method }, "Pedido enviado.");
  // O pedido já está salvo. Se o parceiro demorar, a rotina de um minuto tenta de novo.
  if (r?.ok) await syncPartner().catch((e) => console.error("parceiro", (e as Error).message));
  return r;
}
export async function cancelCredit(_: FormState, f: FormData) {
  const r = await run("cancel_credit_request", { p_id: text(f, "id"), p_reason: text(f, "reason") || null }, "");
  if (!r?.error) await syncPartner().catch((e) => console.error("parceiro", (e as Error).message)); // apaga o Pix no parceiro
  return r;
}
export async function sendInstructions(_: FormState, f: FormData) {
  await requireStaff("admin", "finance");
  return run("send_payment_instructions", { p_id: text(f, "id"), p_text: text(f, "text") }, "Dados enviados para a empresa.");
}
export async function settleCredit(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff("admin", "finance");
  const p = z.object({ amount, paid_on: z.iso.date("Informe a data.") }).safeParse({ amount: text(f, "amount"), paid_on: text(f, "paid_on") });
  return p.success ? run("settle_credit_request", { p_id: text(f, "id"), p_amount_cents: p.data.amount, p_paid_on: p.data.paid_on, p_reference: text(f, "reference") }, "") : { error: firstError(p.error) };
}
export async function acceptContract(_: FormState, f: FormData): Promise<FormState> {
  if (f.get("agree") !== "1") return { error: "Marque que você leu e concorda." };
  return run("accept_contract", { p_version: text(f, "version"), p_name: text(f, "signer") || null, p_role: text(f, "role") || null }, "Contrato aceito.");
}
export async function saveContractDraft(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff("admin");
  return run("save_contract_draft", { p_title: text(f, "title"), p_body: text(f, "body").replace(/\r\n/g, "\n"), p_audience: text(f, "audience") }, "Rascunho salvo.");
}
export async function saveContractSettings(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff("admin");
  const d = Object.fromEntries(["legal_name", "cnpj", "address", "city", "refund_days", "payout_days", "contact_months"].map((k) => [k, text(f, k)]));
  return run("save_contract_settings", { d, p_drafts: drafts }, "Dados salvos nos contratos.");
}
export async function publishContracts(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff("admin");
  if (f.get("sure") !== "1") return { error: "Confirme que o advogado revisou o texto." };
  return run("publish_contracts", {}, "Contratos publicados.");
}
