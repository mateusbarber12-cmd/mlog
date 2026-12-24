import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { getAccount } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../(auth)/actions";
import { AccountNav } from "./nav";

export const metadata: Metadata = { title: "Minha conta", robots: { index: false } };
export default async function Layout({ children }: { children: React.ReactNode }) {
  const account = await getAccount();
  const { count } = account ? await (await createClient()).from("notifications").select("id", { count: "exact", head: true }).is("read_at", null) : { count: 0 };
  return (
    <div className="min-h-dvh bg-soft">
      <header className="bg-ink text-white"><div className="mx-auto flex max-w-5xl items-center justify-between p-4"><Logo dark className="h-11" /><form action={signOut}><button className="min-h-11 px-3 underline">Sair</button></form></div>{account?.active && !account.roles.length && (account.companyId || account.professionalId) && <AccountNav professional={!!account.professionalId} unread={count ?? 0} />}</header>
      <main className="mx-auto max-w-5xl p-4 sm:py-8">{children}</main>
    </div>
  );
}
