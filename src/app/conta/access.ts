import { redirect } from "next/navigation";
import { getAccount } from "@/lib/auth";

/** Exige uma empresa ou um profissional com cadastro. */
export async function requireMember(kind?: "company" | "professional") {
  const a = await getAccount();
  if (!a) redirect("/login");
  if (!a.active || a.roles.length || !(kind === "company" ? a.companyId : kind === "professional" ? a.professionalId : a.companyId || a.professionalId)) redirect("/conta");
  return a;
}
