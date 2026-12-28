import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../access";

/** Cursos que a pessoa concluiu, com o código do certificado. */
export async function loadCourses() {
  const { professionalId } = await requireMember("professional"), db = await createClient();
  const { data, error } = await db.from("course_completions").select("course, code, completed_at").eq("professional_id", professionalId!).order("completed_at");
  if (error) throw error;
  return data as { course: string; code: string; completed_at: string }[];
}
/** Aulas concluídas, no formato "curso-número". */
export async function loadLessons() {
  const { professionalId } = await requireMember("professional"), db = await createClient();
  const { data, error } = await db.from("course_lessons").select("course, lesson").eq("professional_id", professionalId!);
  if (error) throw error;
  return new Set((data as { course: string; lesson: number }[]).map((r) => `${r.course}-${r.lesson}`));
}
