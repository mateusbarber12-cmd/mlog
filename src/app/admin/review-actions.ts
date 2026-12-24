"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { dbError } from "@/lib/db-errors";
import { cnpj, cpf } from "@/lib/format";
import { toCents, type FormState } from "@/lib/parse";
import { createClient } from "@/lib/supabase/server";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
type Result = { error: { code?: string; message: string } | null };
const finish = ({ error }: Result, ok: string): FormState => { if (error) return dbError(error); revalidatePath("/admin", "layout"); return { ok }; };

export async function reviewRegistration(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff("admin", "operations");
  const db = await createClient();
  return finish(await db.rpc(form.get("table") === "company" ? "review_company" : "review_professional", { p_id: text(form, "id"), p_status: text(form, "status"), p_note: text(form, "note") }), "Situação atualizada.");
}
export async function reviewDocument(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff("admin", "operations");
  return finish(await (await createClient()).rpc("review_document", { p_id: text(form, "id"), p_approve: form.get("approve") === "true", p_note: text(form, "note") }), "Documento analisado.");
}
export async function linkAccount(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff("admin", "operations");
  return finish(await (await createClient()).rpc("link_account", { p_email: text(form, "email"), p_company: text(form, "company_id") || null, p_professional: text(form, "professional_id") || null }), "Acesso liberado.");
}
export async function setLimit(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff("admin", "finance");
  const cents = toCents(text(form, "limit"));
  if (cents === null || cents > 1e11) return { error: "Informe um valor válido." };
  return finish(await (await createClient()).rpc("set_credit_limit", { p_company: text(form, "id"), p_cents: cents }), "Limite salvo.");
}
export async function revealAccount(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff("finance");
  const { data, error } = await (await createClient()).rpc("reveal_payment_account", { p_professional: text(form, "id") });
  if (error) return dbError(error);
  if (!data) return { error: "Nenhuma conta informada." };
  return { ok: `${data.holder_name}, ${data.document.length === 11 ? cpf(data.document) : cnpj(data.document)}. Pix: ${data.pix_key}` };
}
