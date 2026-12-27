import { redirect } from "next/navigation";
import type { Contact } from "@/components/contact-form";
import { getAccount } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Exige uma empresa ou um profissional com cadastro. */
export async function requireMember(kind?: "company" | "professional") {
  const a = await getAccount();
  if (!a) redirect("/login");
  if (!a.active || a.roles.length || !(kind === "company" ? a.companyId : kind === "professional" ? a.professionalId : a.companyId || a.professionalId)) redirect("/conta");
  return a;
}

/** Contato da própria pessoa, usado no perfil e no lembrete da tela inicial. */
export async function loadContact() {
  const db = await createClient(), { data: auth } = await db.auth.getUser();
  if (!auth.user) redirect("/login");
  const { data, error } = await db.from("profiles").select("full_name, phone, work_area, job_title, email_alerts, whatsapp_ok, contact_confirmed_at").eq("id", auth.user.id).single();
  if (error) throw error;
  return data as Contact & { contact_confirmed_at: string | null };
}
