import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { MobileBar } from "@/components/mobile-bar";
import { WhatsappLink } from "@/components/whatsapp";
import { loadBalances } from "@/components/statement";
import { getAccount } from "@/lib/auth";
import { money } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../(auth)/actions";
import { SwipeTabs } from "./swipe-tabs";
import { AppBar } from "./app-bar";
import { AccountNav, CompanyNav, HideValues, NoticeBell } from "./nav";

export const metadata: Metadata = { title: "Minha conta", robots: { index: false } };
export const viewport: Viewport = { themeColor: "#0c2a46" };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const account = await getAccount();
  // Aqui, antes de qualquer tela começar a carregar.
  if (!account) redirect("/login");
  const { count } = await (await createClient()).from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  const member = account.active && !account.roles.length && (account.companyId || account.professionalId);
  if (member && account.companyId) return <CompanyShell companyId={account.companyId} name={account.name.split(" ")[0]} unread={count ?? 0}>{children}</CompanyShell>;
  if (member) return <AppShell id={account.professionalId!} unread={count ?? 0}>{children}</AppShell>;
  return (
    <div className="app min-h-dvh bg-[#f6f6f7]">
      <header className="border-b border-[#eaeaea] bg-white"><div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-2"><Logo className="h-11" /><form action={signOut}><button className="min-h-11 px-3 text-[0.95rem] underline underline-offset-4">Sair</button></form></div></header>
      <main className="mx-auto max-w-5xl px-4 pb-12 pt-6 sm:pt-8">{children}</main>
    </div>
  );
}

/** Aplicativo do profissional: barra no topo, conteúdo em uma folha clara e menu embaixo. */
async function AppShell({ id, unread, children }: { id: string; unread: number; children: React.ReactNode }) {
  const db = await createClient(), [me, photo, score] = await Promise.all([db.from("professionals").select("full_name, is_test").eq("id", id).single(), db.rpc("professional_photo_version", { p_id: id }), db.rpc("professional_score", { p_id: id })]);
  for (const x of [me, photo, score]) if (x.error) throw x.error;
  return (
    <div className="app pro flex min-h-dvh flex-col bg-[#0c2a46]">
      {me.data!.is_test && <TestBanner />}
      <AppBar id={id} name={me.data!.full_name.split(" ")[0]} photo={photo.data as number | null} rating={score.data.rating ? Number(score.data.rating) : null} unread={unread} />
      <AccountNav />
      <main className="flex-1 rounded-t-[1.75rem] bg-sheet md:rounded-none"><div className="mx-auto max-w-5xl px-4 pb-28 pt-5 md:pb-12 md:pt-8"><SwipeTabs>{children}</SwipeTabs></div></main>
    </div>
  );
}

const TestBanner = () => <p className="bg-peach px-4 py-1.5 text-center text-xs font-medium text-brand-dark">Conta de teste. Depósitos, pagamentos e reembolsos são simulados, sem dinheiro real.</p>;

/** Painel da empresa: barra no topo com saldo e avisos, e menu lateral. */
async function CompanyShell({ companyId, name, unread, children }: { companyId: string; name: string; unread: number; children: React.ReactNode }) {
  const [b, company] = await Promise.all([loadBalances("company", companyId), (await createClient()).from("companies").select("is_test, trade_name, legal_name").eq("id", companyId).single()]);
  if (company.error) throw company.error;
  return (
    <div className="app shell min-h-dvh max-lg:flex max-lg:flex-col max-lg:bg-[#0c2a46] lg:bg-sheet">
      {company.data.is_test && <TestBanner />}
      <MobileBar panel="company" name={name} company={company.data.trade_name || company.data.legal_name}><HideValues dark /><NoticeBell unread={unread} /></MobileBar>
      <header className="z-20 hidden border-b border-[#eaeaea] bg-white lg:sticky lg:top-0 lg:block">
        <div className="flex min-h-19 items-center justify-between gap-3 px-4 lg:px-6">
          <div className="flex items-center gap-4"><Logo className="h-11" /><p className="hidden border-l border-[#dfe2e4] pl-4 font-semibold lg:block">Painel da empresa</p></div>
          <div className="flex items-center gap-1">
            <p className="hidden text-[0.95rem] sm:block">Disponível: <strong className="font-semibold tabular-nums text-[#0b6455]">{money(b.company_credit ?? 0)}</strong></p>
            <HideValues /><NoticeBell unread={unread} />
            <form action={signOut}><button className="min-h-11 px-3 text-[0.95rem] underline underline-offset-4">Sair</button></form>
          </div>
        </div>
      </header>
      <div className="max-lg:flex max-lg:flex-1 max-lg:flex-col max-lg:rounded-t-[1.75rem] max-lg:bg-sheet lg:grid lg:grid-cols-[17rem_1fr]">
        <aside className="lg:min-h-[calc(100dvh-4.75rem)] lg:border-r lg:border-[#eaeaea] lg:bg-white"><CompanyNav /></aside>
        <main className="mx-auto w-full min-w-0 max-w-6xl px-4 pb-24 pt-5 sm:pt-8 lg:px-8 lg:pb-14">{children}<p className="mt-10 flex flex-wrap items-center gap-4 text-muted">Precisa de ajuda?<WhatsappLink text="Olá! Sou cliente da Mlog e preciso de ajuda com o painel da empresa.">Falar com a Mlog</WhatsappLink></p></main>
      </div>
    </div>
  );
}
