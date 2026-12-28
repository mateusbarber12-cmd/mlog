"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { course } from "@/lib/courses";
import { dbError } from "@/lib/db-errors";
import type { FormState } from "@/lib/parse";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../access";

/** Resposta da pergunta de uma aula. Quem corrige é o banco. */
export async function answerCourseLesson(_: FormState, f: FormData): Promise<FormState> {
  await requireMember("professional");
  const c = course(String(f.get("course"))), n = Number(f.get("lesson")), answer = Number(f.get("answer") ?? -1);
  if (!c?.exam || !c.lessons[n - 1]) return { error: "Aula não encontrada." };
  if (!Number.isInteger(answer) || answer < 0) return { error: "Escolha uma resposta." };
  const { data, error } = await (await createClient()).rpc("complete_course_lesson", { p_course: c.id, p_lesson: n, p_answer: answer });
  if (error) return dbError(error);
  if (!data) return { error: "Ainda não. Reveja a aula e tente outra resposta." };
  revalidatePath("/conta", "layout");
  redirect(c.lessons[n] ? `/conta/treinalog/${c.id}/aula/${n + 1}` : `/conta/treinalog/${c.id}#prova`);
}

/** Prova final. Quem corrige é o banco. */
export async function finishCourse(_: FormState, f: FormData): Promise<FormState> {
  await requireMember("professional");
  const c = course(String(f.get("course")));
  if (!c) return { error: "Curso não encontrado." };
  const answers = (c.exam ?? []).map((_q, i) => Number(f.get(`q${i}`) ?? -1));
  if (answers.some((n) => !Number.isInteger(n) || n < 0)) return { error: "Responda a todas as perguntas." };
  const { data, error } = await (await createClient()).rpc("complete_course", { p_course: c.id, p_answers: answers });
  if (error) return dbError(error);
  const wrong = (data as { wrong: number[] }).wrong;
  if (wrong.length) return { error: `Quase lá! Reveja ${wrong.length === 1 ? "a pergunta" : "as perguntas"} ${new Intl.ListFormat("pt-BR").format(wrong.map(String))} e tente de novo.` };
  revalidatePath("/conta", "layout");
  redirect(c.id === "integracao" ? "/conta/integracao" : `/conta/treinalog/${c.id}`);
}
