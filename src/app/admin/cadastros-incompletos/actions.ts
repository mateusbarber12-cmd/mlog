"use server";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { dbError } from "@/lib/db-errors";
import type { FormState } from "@/lib/parse";
import { createClient } from "@/lib/supabase/server";
import type { Unfinished } from "./page";

export async function resendTo(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff("admin", "operations");
  const db = await createClient(), { data, error } = await db.rpc("unfinished_signups");
  if (error) return dbError(error);
  const person = (data as Unfinished[]).find((x) => x.id === form.get("id"));
  if (!person || person.confirmed) return { error: "Esta pessoa já confirmou o e-mail. Atualize a página." };
  const sent = await db.auth.resend({ type: "signup", email: person.email });
  if (sent.error?.status === 429) return { error: "Aguarde um minuto antes de enviar de novo." };
  if (sent.error) { console.error("resend", sent.error.code); return { error: "Não foi possível enviar agora. Tente de novo em instantes." }; }
  return { ok: "E-mail enviado." };
}

/** Perfil pronto para teste, sem documentos. Só o administrador cria. */
export async function createTest(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff("admin");
  const kind = String(form.get("kind")), { data, error } = await (await createClient()).rpc("create_test_profile", { p_user: form.get("id"), p_kind: kind });
  if (error) return dbError(error);
  redirect(`/admin/${kind === "company" ? "empresas" : "profissionais"}/${data}`);
}
