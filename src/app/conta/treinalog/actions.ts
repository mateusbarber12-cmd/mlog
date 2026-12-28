"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { course } from "@/lib/courses";
import { dbError } from "@/lib/db-errors";
import type { FormState } from "@/lib/parse";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../access";

/** Envia as respostas. Quem corrige é o banco. */
export async function finishCourse(_: FormState, f: FormData): Promise<FormState> {
  await requireMember("professional");
  const c = course(String(f.get("course")));
  if (!c) return { error: "Curso não encontrado." };
  const answers = (c.questions ?? []).map((_q, i) => Number(f.get(`q${i}`) ?? -1));
  if (answers.some((n) => !Number.isInteger(n) || n < 0)) return { error: "Responda a todas as perguntas." };
  const { data, error } = await (await createClient()).rpc("complete_course", { p_course: c.id, p_answers: answers });
  if (error) return dbError(error);
  const wrong = (data as { wrong: number[] }).wrong;
  if (wrong.length) return { error: `Quase lá! Reveja ${wrong.length === 1 ? "a pergunta" : "as perguntas"} ${wrong.join(" e ")} e tente de novo.` };
  revalidatePath("/conta", "layout");
  redirect(c.id === "integracao" ? "/conta/integracao" : `/conta/treinalog/${c.id}`);
}
