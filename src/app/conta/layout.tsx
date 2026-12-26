import type { Metadata, Viewport } from "next";
import { Logo } from "@/components/logo";
import { getAccount } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../(auth)/actions";
import { AccountNav, NoticeBell } from "./nav";

export const metadata: Metadata = { title: "Minha conta", robots: { index: false } };
/** viewportFit deixa o menu de baixo respeitar a área segura do celular. */
export const viewport: Viewport = { themeColor: "#ffffff", viewportFit: "cover" };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const account = await getAccount();
  const { count } = account ? await (await createClient()).from("notifications").select("id", { count: "exact", head: true }).is("read_at", null) : { count: 0 };
  const member = account?.active && !account.roles.length && (account.companyId || account.professionalId);
  return (
    <div className="app min-h-dvh bg-[#f6f6f7]">
      <header className="border-b border-[#eaeaea] bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-2"><Logo className="h-11" />
          <div className="flex items-center">{member && <NoticeBell unread={count ?? 0} />}<form action={signOut}><button className="min-h-11 px-3 text-[0.95rem] underline underline-offset-4">Sair</button></form></div></div>
        {member && <AccountNav professional={!!account.professionalId} />}
      </header>
      <main className={`mx-auto max-w-5xl px-4 pt-6 sm:pt-8 ${member ? "pb-28 md:pb-12" : "pb-12"}`}>{children}</main>
    </div>
  );
}
