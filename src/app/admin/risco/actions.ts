"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { dbError } from "@/lib/db-errors";
import type { FormState } from "@/lib/parse";
import { createClient } from "@/lib/supabase/server";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function saveRiskSettings(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff("admin");
  const { error } = await (await createClient()).rpc("save_risk_settings", { p_provider: text(form, "provider"), p_kinds: form.getAll("kinds").map(String) });
  if (error) return dbError(error);
  revalidatePath("/admin", "layout");
  return { ok: "Regra salva." };
}
export async function recordRiskCheck(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff("admin", "operations");
  const { error } = await (await createClient()).rpc("record_risk_check", { p_professional: text(form, "id"), p_result: text(form, "result"), p_protocol: text(form, "protocol"), p_checked: text(form, "checked") || null, p_expires: text(form, "expires") || null, p_note: text(form, "note") });
  if (error) return dbError(error);
  revalidatePath("/admin", "layout");
  return { ok: "Consulta registrada." };
}
