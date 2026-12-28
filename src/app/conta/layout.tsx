import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { WhatsappLink } from "@/components/whatsapp";
import { loadBalances } from "@/components/statement";
import { getAccount } from "@/lib/auth";
import { money } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../(auth)/actions";
import { SwipeTabs } from "./swipe-tabs";
import { AccountNav, CompanyNav, HideValues, NoticeBell } from "./nav";

export const metadata: Metadata = { title: "Minha conta", robots: { index: false } };
/** viewportFit deixa o menu de baixo respeitar a área segura do celular. */
export const viewport: Viewport = { themeColor: "#ffffff", viewportFit: "cover" };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const account = await getAccount();
  // Aqui, antes de qualquer tela começar a carregar.
  if (!account) redirect("/login");
  const { count } = await (await createClient()).from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  const member = account.active && !account.roles.length && (account.companyId || account.professionalId);
  if (member && account.companyId) return <CompanyShell companyId={account.companyId} unread={count ?? 0}>{children}</CompanyShell>;
  const test = member && (await (await createClient()).from("professionals").select("is_test").eq("id", account.professionalId!).maybeSingle()).data?.is_test;
  return (
    <div className="app min-h-dvh bg-[#f6f6f7]">
      {test && <TestBanner />}
      <header style={{ viewTransitionName: "app-top" }} className="border-b border-[#eaeaea] bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-2"><Logo className="h-11" />
          <div className="flex items-center">{member && <NoticeBell unread={count ?? 0} />}<form action={signOut}><button className="min-h-11 px-3 text-[0.95rem] underline underline-offset-4">Sair</button></form></div></div>
      </header>
      {member && <AccountNav />}
      <main className={`mx-auto max-w-5xl px-4 pt-6 sm:pt-8 ${member ? "pb-28 md:pb-12" : "pb-12"}`}>{member ? <SwipeTabs>{children}</SwipeTabs> : children}</main>
    </div>
  );
}

const TestBanner = () => <p className="bg-[#0c2a46] px-4 py-2 text-center text-sm font-medium text-white">Conta de teste. Depósitos, pagamentos e reembolsos são simulados, sem dinheiro real.</p>;

/** Painel da empresa: barra no topo com saldo e avisos, e menu lateral. */
async function CompanyShell({ companyId, unread, children }: { companyId: string; unread: number; children: React.ReactNode }) {
  const [b, company] = await Promise.all([loadBalances("company", companyId), (await createClient()).from("companies").select("is_test").eq("id", companyId).single()]);
  if (company.error) throw company.error;
  return (
    <div className="app min-h-dvh bg-[#f6f6f7]">
      {company.data.is_test && <TestBanner />}
      <header className="z-20 border-b border-[#eaeaea] bg-white lg:sticky lg:top-0">
        <div className="flex min-h-19 items-center justify-between gap-3 px-4 lg:px-6">
          <div className="flex items-center gap-4"><Logo className="h-11" /><p className="hidden border-l border-[#dfe2e4] pl-4 font-semibold lg:block">Painel da empresa</p></div>
          <div className="flex items-center gap-1">
            <p className="hidden text-[0.95rem] sm:block">Disponível: <strong className="font-semibold tabular-nums text-[#0b6455]">{money(b.company_credit ?? 0)}</strong></p>
            <HideValues /><NoticeBell unread={unread} />
            <form action={signOut}><button className="min-h-11 px-3 text-[0.95rem] underline underline-offset-4">Sair</button></form>
          </div>
        </div>
      </header>
      <div className="lg:grid lg:grid-cols-[15rem_1fr]">
        <aside className="lg:min-h-[calc(100dvh-4.75rem)] lg:border-r lg:border-[#eaeaea] lg:bg-white"><CompanyNav /></aside>
        <main className="mx-auto w-full min-w-0 max-w-6xl px-4 pb-28 pt-6 sm:pt-8 lg:px-8 lg:pb-14">{children}<p className="mt-10 flex flex-wrap items-center gap-4 text-muted">Precisa de ajuda?<WhatsappLink text="Olá! Sou cliente da Mlog e preciso de ajuda com o painel da empresa.">Falar com a Mlog</WhatsappLink></p></main>
      </div>
    </div>
  );
}
