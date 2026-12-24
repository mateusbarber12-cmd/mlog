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
  const [profile, roles] = await Promise.all([
    supabase.from("profiles").select("full_name, active").eq("id", data.user.id).single(),
    supabase.from("staff_roles").select("role").eq("user_id", data.user.id),
  ]);
  if (profile.error) throw profile.error;
  if (roles.error) throw roles.error;
  return {
    email: data.user.email ?? "",
    name: profile.data.full_name || data.user.email || "",
    active: profile.data.active as boolean,
    roles: roles.data.map((r) => r.role as StaffRole),
  };
});

/** Exige equipe MLOG, opcionalmente com um dos papéis dados. */
export async function requireStaff(...allowed: StaffRole[]) {
  const account = await getAccount();
  if (!account) redirect("/login");
  if (!account.active || account.roles.length === 0) redirect("/conta");
  if (allowed.length && !allowed.some((r) => account.roles.includes(r))) redirect("/admin");
  return account;
}
