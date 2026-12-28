"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAccount } from "@/lib/auth";
import { dbError } from "@/lib/db-errors";
import type { FormState } from "@/lib/parse";
import { createClient } from "@/lib/supabase/server";

async function run(name: string, args: Record<string, unknown>, ok: string): Promise<FormState> {
  if (!(await getAccount())) redirect("/login");
  const { error } = await (await createClient()).rpc(name, args);
  if (error) return dbError(error);
  revalidatePath("/conta", "layout"); revalidatePath("/admin", "layout");
  return { ok };
}
export const savePhoto = async (image: string): Promise<FormState> => run("save_photo", { p_image: String(image) }, "Foto salva.");
export const removePhoto = async (_: FormState, f: FormData): Promise<FormState> => run("remove_photo", { p_id: String(f.get("id")) }, "Foto removida.");
