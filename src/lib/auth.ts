import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "./supabase/server";

export type StaffRole = "admin" | "operations" | "finance";
export const roleLabels: Record<StaffRole, string> = {
  admin: "Administrador",
  operations: "Operação",
  finance: "Financeiro",
};

export const getAccount = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const [claims, profile, roles, member, professional] = await Promise.all([
    supabase.auth.getClaims(),
    supabase.from("profiles").select("full_name, active").eq("id", data.user.id).single(),
    supabase.from("staff_roles").select("role").eq("user_id", data.user.id),
    supabase.from("company_members").select("company_id").eq("user_id", data.user.id).limit(1).maybeSingle(),
    supabase.from("professionals").select("id").eq("user_id", data.user.id).maybeSingle(),
  ]);
  if (profile.error) throw profile.error;
  for (const r of [roles, member, professional]) if (r.error) throw r.error;
  return {
    email: data.user.email ?? "",
    name: profile.data.full_name || data.user.email || "",
    active: profile.data.active as boolean,
    companyId: (member.data?.company_id ?? null) as string | null,
    professionalId: (professional.data?.id ?? null) as string | null,
    wants: data.user.user_metadata?.perfil === "empresa" ? "empresa" : data.user.user_metadata?.perfil === "profissional" ? "profissional" : data.user.user_metadata?.perfil === "transportador" ? "transportador" : null,
    /** Passou pela segunda etapa do login. O banco exige o mesmo da equipe. */
    verified: claims.data?.claims.aal === "aal2",
    roles: roles.data!.map((r) => r.role as StaffRole),
  };
});

/** Exige equipe MLOG, opcionalmente com um dos papéis dados. */
export async function requireStaff(...allowed: StaffRole[]) {
  const account = await getAccount();
  if (!account) redirect("/login");
  if (!account.active || account.roles.length === 0) redirect(account.active && (account.professionalId || account.companyId) ? "/conta/inicio" : "/conta");
  if (!account.verified) redirect("/verificar");
  if (allowed.length && !allowed.some((r) => account.roles.includes(r))) redirect("/admin");
  return account;
}
