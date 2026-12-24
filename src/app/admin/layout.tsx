import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { requireStaff, roleLabels } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../(auth)/actions";
import { AdminNav } from "./nav";

export const metadata: Metadata = { title: "Painel", robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const account = await requireStaff();
  const canSeeContacts = account.roles.some((r) => r !== "finance");
  const { count } = canSeeContacts
    ? await (await createClient()).from("contact_requests").select("id", { count: "exact", head: true }).eq("status", "new")
    : { count: 0 };
  return (
    <div className="min-h-dvh bg-soft md:grid md:grid-cols-[15rem_1fr]">
      <aside className="bg-ink p-4 text-white md:sticky md:top-0 md:flex md:h-dvh md:flex-col">
        <div className="mb-4 flex items-center justify-between md:mb-8">
          <Logo dark className="h-11" />
          <form action={signOut} className="md:hidden"><button className="min-h-11 px-3 underline">Sair</button></form>
        </div>
        <AdminNav canSeeContacts={canSeeContacts} isAdmin={account.roles.includes("admin")} newContacts={count ?? 0} />
        <div className="mt-auto hidden border-t border-white/25 pt-4 md:block">
          <p className="truncate font-semibold">{account.name}</p>
          <p className="text-sm text-white/80">{account.roles.map((r) => roleLabels[r]).join(", ")}</p>
          <form action={signOut}><button className="min-h-11 underline">Sair</button></form>
        </div>
      </aside>
      <main className="min-w-0 p-4 sm:p-8">{children}</main>
    </div>
  );
}
