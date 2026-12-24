"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { dbError } from "@/lib/db-errors";
import { firstError, type FormState } from "@/lib/parse";
import { createClient } from "@/lib/supabase/server";

async function run(name: string, args: Record<string, unknown>, ok: string): Promise<FormState> {
  const { error } = await (await createClient()).rpc(name, args);
  if (error) return dbError(error);
  revalidatePath("/admin/equipe");
  return { ok };
}
export async function setRole(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff("admin");
  const p = z.object({ email: z.email("Informe um e-mail válido."), role: z.enum(["admin", "operations", "finance"], "Escolha o papel.") }).safeParse({ email: String(form.get("email") ?? "").trim(), role: form.get("role") });
  if (!p.success) return { error: firstError(p.error) };
  return run("set_staff_role", { p_email: p.data.email, p_role: p.data.role }, "Acesso salvo.");
}
export async function removeStaff(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff("admin");
  return run("remove_staff", { p_user: form.get("id") }, "");
}
export async function resetTwoSteps(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff("admin");
  return run("reset_staff_two_steps", { p_user: form.get("id") }, "Pronto. A pessoa configura de novo ao entrar.");
}
