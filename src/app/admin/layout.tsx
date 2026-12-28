import type { Metadata } from "next";
import { HideValues } from "../conta/nav";
import { Logo } from "@/components/logo";
import { requireStaff, roleLabels } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../(auth)/actions";
import { AdminNav, type NavItem } from "./nav";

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
    <div className="app admin min-h-dvh bg-[#f6f6f7] md:grid md:grid-cols-[15rem_1fr]">
      <aside className="border-b border-[#eaeaea] bg-white p-4 md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:overflow-y-auto md:border-b-0 md:border-r">
        <div className="mb-4 flex items-center justify-between md:mb-8">
          <Logo className="h-11" />
          <form action={signOut} className="md:hidden"><button className="min-h-11 px-3 underline">Sair</button></form>
        </div>
        <AdminNav items={items} />
        <div className="mt-auto hidden shrink-0 md:block">
          <p className="mt-4 truncate border-t border-[#eaeaea] pt-4 font-semibold">{account.name}</p>
          <p className="text-sm text-muted">{account.roles.map((r) => roleLabels[r]).join(", ")}</p>
          <div className="flex items-center justify-between"><form action={signOut}><button className="min-h-11 underline underline-offset-4">Sair</button></form><HideValues /></div>
        </div>
      </aside>
      <main className="min-w-0 p-4 sm:p-8">{children}</main>
    </div>
  );
}
