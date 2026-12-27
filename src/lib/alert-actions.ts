"use server";
import { revalidatePath } from "next/cache";
import { dbError } from "./db-errors";
import type { FormState } from "./parse";
import { createClient } from "./supabase/server";

export async function setEmailAlerts(_: FormState, form: FormData): Promise<FormState> {
  const { error } = await (await createClient()).rpc("set_email_alerts", { p_on: form.get("on") === "1" });
  if (error) return dbError(error);
  revalidatePath("/conta/avisos");
  revalidatePath("/admin");
  return { ok: "Salvo." };
}
