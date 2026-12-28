"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { dbError } from "@/lib/db-errors";
import { lessonsFor } from "@/lib/onboarding";
import type { FormState } from "@/lib/parse";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../access";

/** Confere a resposta e registra a lição. */
export async function answerLesson(_: FormState, f: FormData): Promise<FormState> {
  const { professionalId } = await requireMember("professional"), db = await createClient();
  const { data, error } = await db.from("professionals").select("kinds").eq("id", professionalId!).single();
  if (error) throw error;
  const list = lessonsFor(data.kinds), i = list.findIndex((l) => l.id === f.get("lesson")), lesson = list[i];
  if (!lesson) return { error: "Lição não encontrada." };
  if (Number(f.get("answer") ?? -1) !== lesson.answer) return { error: "Ainda não. Leia os pontos de novo e tente outra resposta." };
  const saved = await db.rpc("complete_lesson", { p_lesson: lesson.id });
  if (saved.error) return dbError(saved.error);
  revalidatePath("/conta", "layout");
  redirect(list[i + 1] ? `/conta/integracao/${list[i + 1].id}` : "/conta/integracao");
}
