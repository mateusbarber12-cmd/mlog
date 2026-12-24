"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function updateContact(form: FormData) {
  await requireStaff("admin", "operations");
  const d = z.object({ id: z.uuid(), status: z.enum(["new", "in_progress", "closed"]) }).parse(Object.fromEntries(form));
  const { error } = await (await createClient()).from("contact_requests").update({ status: d.status }).eq("id", d.id);
  if (error) throw error;
  revalidatePath("/admin", "layout");
}
