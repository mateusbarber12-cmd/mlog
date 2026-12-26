"use server";
import { redirect } from "next/navigation";
import { getAccount } from "@/lib/auth";
import { dbError } from "@/lib/db-errors";
import type { FormState } from "@/lib/parse";
import { createClient } from "@/lib/supabase/server";

/** Confere a senha, remove os arquivos e só então apaga os dados. Se parar no meio, a pessoa pode repetir. */
export async function deleteAccount(_: FormState, form: FormData): Promise<FormState> {
  const account = await getAccount();
  if (!account) redirect("/login");
  if (form.get("sure") !== "on") return { error: "Marque que entendeu que a exclusão é definitiva." };
  const db = await createClient();
  const { error: wrong } = await db.auth.signInWithPassword({ email: account.email, password: String(form.get("password") ?? "") });
  if (wrong) return { error: wrong.status === 429 ? "Muitas tentativas. Aguarde alguns minutos." : "Senha incorreta." };
  const start = await db.rpc("start_account_deletion");
  if (start.error) return dbError(start.error);
  const files = start.data as string[];
  for (let i = 0; i < files.length; i += 100) {
    const { error } = await db.storage.from("documents").remove(files.slice(i, i + 100));
    if (error) { console.error("delete files", error.message); return { error: "Não foi possível apagar seus documentos agora. Tente de novo em instantes." }; }
  }
  const { error } = await db.rpc("finish_account_deletion");
  if (error) return dbError(error);
  await db.auth.signOut({ scope: "local" });
  redirect("/excluir-conta?ok=1");
}
