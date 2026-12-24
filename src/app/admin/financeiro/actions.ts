"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { dbError } from "@/lib/db-errors";
import { parseBankFile } from "@/lib/bank-file";
import { firstError, moneyField, type FormState } from "@/lib/parse";
import { createClient } from "@/lib/supabase/server";

const amount = moneyField("Informe um valor válido.").refine((v) => v > 0, "Informe um valor maior que zero.");
const key = z.uuid("Atualize a página e tente de novo.");
const refresh = (ok: string): FormState => { revalidatePath("/admin", "layout"); return { ok }; };

export async function moveCredit(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff("admin", "finance");
  const p = z.object({ id: z.uuid(), key, type: z.enum(["record_deposit", "refund_company"]), amount, paid_on: z.iso.date("Informe a data."), reference: z.string().trim().min(3, "Informe a identificação do comprovante.").max(120, "Use até 120 letras.") }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: firstError(p.error) };
  const { error } = await (await createClient()).rpc(p.data.type, { p_company: p.data.id, p_amount_cents: p.data.amount, p_paid_on: p.data.paid_on, p_reference: p.data.reference, p_request_key: p.data.key });
  return error ? dbError(error) : refresh(p.data.type === "record_deposit" ? "Depósito registrado." : "Devolução registrada.");
}

export async function moveBlock(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff("admin", "finance");
  const p = z.object({ id: z.uuid(), key, block: z.enum(["true", "false"]), amount, reason: z.string().trim().min(5, "Informe o motivo.").max(200, "Use até 200 letras.") }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: firstError(p.error) };
  const { error } = await (await createClient()).rpc("set_balance_block", { p_professional: p.data.id, p_amount_cents: p.data.amount, p_block: p.data.block === "true", p_reason: p.data.reason, p_request_key: p.data.key });
  return error ? dbError(error) : refresh(p.data.block === "true" ? "Valor bloqueado." : "Valor desbloqueado.");
}

export async function reverse(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff("admin", "finance");
  const reason = String(form.get("reason") ?? "").trim();
  if (reason.length < 5 || reason.length > 200) return { error: "Informe o motivo, com 5 a 200 letras." };
  const { data, error } = await (await createClient()).rpc("reverse_transaction", { p_transaction: form.get("id"), p_reason: reason });
  if (error) return dbError(error);
  refresh("");
  redirect(`/admin/financeiro/lancamento/${data}`);
}

export async function recordPayout(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff("admin", "finance");
  const p = z.object({ id: z.uuid(), key, services: z.array(z.uuid()).min(1, "Marque pelo menos um serviço."), paid_on: z.iso.date("Informe a data."), reference: z.string().trim().min(3, "Informe a identificação do comprovante.").max(120, "Use até 120 letras.") })
    .safeParse({ ...Object.fromEntries(form), services: form.getAll("services") });
  if (!p.success) return { error: firstError(p.error) };
  const { error } = await (await createClient()).rpc("record_payout", { p_professional: p.data.id, p_services: p.data.services, p_paid_on: p.data.paid_on, p_reference: p.data.reference, p_request_key: p.data.key });
  return error ? dbError(error) : refresh("Repasse registrado.");
}

export async function importStatement(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff("admin", "finance");
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Escolha o arquivo do banco." };
  if (file.size > 2 * 1024 * 1024) return { error: "O arquivo passa de 2 MB. Baixe um período menor." };
  const parsed = parseBankFile(new Uint8Array(await file.arrayBuffer()));
  if ("error" in parsed) return parsed;
  const { error } = await (await createClient()).rpc("import_bank_statement", { p_file: file.name, p_lines: parsed.lines });
  return error ? dbError(error) : refresh("Extrato importado. Confira as pendências abaixo.");
}
export async function matchLine(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff("admin", "finance");
  const payment = String(form.get("payment") ?? "");
  if (form.get("undo") !== "1" && !payment) return { error: "Escolha o registro." };
  const { error } = await (await createClient()).rpc("match_bank_line", { p_item: Number(form.get("item")), p_payment: payment || null });
  return error ? dbError(error) : refresh("");
}
export async function explainLine(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff("admin", "finance");
  const { error } = await (await createClient()).rpc("explain_bank_line", { p_item: Number(form.get("item")), p_note: String(form.get("note") ?? "") });
  return error ? dbError(error) : refresh("");
}
