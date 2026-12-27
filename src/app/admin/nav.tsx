"use client";
import { AlertTriangle, Building2, History, ShieldCheck, ClipboardList, Inbox, LayoutDashboard, SlidersHorizontal, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const icons = { "/admin": LayoutDashboard, "/admin/servicos": ClipboardList, "/admin/ocorrencias": AlertTriangle, "/admin/equipe": ShieldCheck, "/admin/auditoria": History, "/admin/empresas": Building2, "/admin/profissionais": Users, "/admin/financeiro": Wallet, "/admin/contatos": Inbox, "/admin/configuracoes": SlidersHorizontal };
export type NavItem = { href: keyof typeof icons; label: string; count?: number };

export function AdminNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Painel" className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-col md:px-0">
      {items.map(({ href, label, count = 0 }) => {
        const Icon = icons[href];
        return (
          <Link key={href} href={href} aria-current={(href === "/admin" ? path === href : path.startsWith(href)) ? "page" : undefined}
            className="flex min-h-12 shrink-0 items-center gap-2 rounded-md px-3 font-medium text-white hover:bg-white/10 md:gap-3 aria-[current=page]:bg-brand aria-[current=page]:text-ink">
            <Icon className="size-5" aria-hidden />{label}
            {count > 0 && <span className="ml-auto rounded-full bg-white px-2 text-sm font-semibold text-ink" aria-label={`${count} para analisar`}>{count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
