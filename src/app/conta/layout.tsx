import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { getAccount } from "@/lib/auth";
import { signOut } from "../(auth)/actions";
import { AccountNav } from "./nav";

export const metadata: Metadata = { title: "Minha conta", robots: { index: false } };
export default async function Layout({ children }: { children: React.ReactNode }) {
  const account = await getAccount();
  return (
    <div className="min-h-dvh bg-soft">
      <header className="bg-ink text-white"><div className="mx-auto flex max-w-5xl items-center justify-between p-4"><Logo dark className="h-11" /><form action={signOut}><button className="min-h-11 px-3 underline">Sair</button></form></div>{account?.active && !account.roles.length && (account.companyId || account.professionalId) && <AccountNav />}</header>
      <main className="mx-auto max-w-5xl p-4 sm:py-8">{children}</main>
    </div>
  );
}
