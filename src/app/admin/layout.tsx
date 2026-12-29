import type { Metadata } from "next";
import { HideValues } from "../conta/nav";
import { Logo } from "@/components/logo";
import { MobileBar } from "@/components/mobile-bar";
import { requireStaff, roleLabels } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../(auth)/actions";
import { AdminMenu, AdminNav, type NavItem } from "./nav";

export const metadata: Metadata = { title: "Painel", robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const account = await requireStaff();
  const ops = account.roles.some((r) => r !== "finance");
  const db = await createClient();
  const fin = account.roles.some((r) => r !== "operations");
  const [companies, professionals, contacts, credits, incidents, notes] = await Promise.all([
    db.from("companies").select("id", { count: "exact", head: true }).eq("status", "pending"),
    db.from("professionals").select("id", { count: "exact", head: true }).eq("status", "pending"),
    ops ? db.from("contact_requests").select("id", { count: "exact", head: true }).eq("status", "new") : { count: 0 },
    fin ? db.from("credit_requests").select("id", { count: "exact", head: true }).in("status", ["open", "waiting_payment"]) : { count: 0 },
    db.from("service_occurrences").select("id", { count: "exact", head: true }).is("resolved_at", null),
    fin ? db.from("service_invoices").select("id", { count: "exact", head: true }).eq("status", "pending") : { count: 0 },
  ]);
  const items: NavItem[] = [
    { href: "/admin", label: "Dashboard" }, { href: "/admin/servicos", label: "Serviços" }, { href: "/admin/ocorrencias", label: "Ocorrências", count: incidents.count ?? 0 }, { href: "/admin/empresas", label: "Empresas", count: companies.count ?? 0 },
    { href: "/admin/profissionais", label: "Profissionais", count: professionals.count ?? 0 },
  ];
  if (ops) items.push({ href: "/admin/risco", label: "Risco" });
  if (fin) items.push({ href: "/admin/financeiro", label: "Financeiro", count: (credits.count ?? 0) + (notes.count ?? 0) });
  if (ops) items.push({ href: "/admin/contatos", label: "Contatos", count: contacts.count ?? 0 });
  if (account.roles.includes("admin")) items.push({ href: "/admin/configuracoes", label: "Regras" }, { href: "/admin/equipe", label: "Equipe" }, { href: "/admin/auditoria", label: "Auditoria" });
  return (
    <div className="app admin shell min-h-dvh max-lg:flex max-lg:flex-col max-lg:bg-[#0c2a46] lg:grid lg:grid-cols-[15rem_1fr] lg:bg-[#f6f6f7]">
      <MobileBar panel="admin"><HideValues dark /></MobileBar>
      <aside className="hidden border-r border-[#eaeaea] bg-white p-4 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-y-auto">
        <div className="mb-8"><Logo className="h-11" /></div>
        <AdminNav items={items} />
        <div className="mt-auto shrink-0">
          <p className="mt-4 truncate border-t border-[#eaeaea] pt-4 font-semibold">{account.name}</p>
          <p className="text-sm text-muted">{account.roles.map((r) => roleLabels[r]).join(", ")}</p>
          <div className="flex items-center justify-between"><form action={signOut}><button className="min-h-11 underline underline-offset-4">Sair</button></form><HideValues /></div>
        </div>
      </aside>
      <main className="min-w-0 px-4 pb-24 pt-5 max-lg:flex-1 max-lg:rounded-t-[1.75rem] max-lg:bg-sheet sm:p-8 max-lg:sm:pb-24">{children}</main>
      <AdminMenu items={items} name={account.name} role={account.roles.map((r) => roleLabels[r]).join(", ")} />
    </div>
  );
}
