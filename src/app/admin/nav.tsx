"use client";
import { AlertTriangle, Building2, Ellipsis, LogOut, History, ShieldAlert, ShieldCheck, ClipboardList, Inbox, LayoutDashboard, SlidersHorizontal, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Modal } from "@/components/modal";
import { signOut } from "../(auth)/actions";

const icons = { "/admin": LayoutDashboard, "/admin/servicos": ClipboardList, "/admin/ocorrencias": AlertTriangle, "/admin/equipe": ShieldCheck, "/admin/auditoria": History, "/admin/empresas": Building2, "/admin/profissionais": Users, "/admin/risco": ShieldAlert, "/admin/financeiro": Wallet, "/admin/contatos": Inbox, "/admin/configuracoes": SlidersHorizontal };
export type NavItem = { href: keyof typeof icons; label: string; count?: number };

const isCurrent = (path: string, href: string) => ((href === "/admin" ? path === href : path.startsWith(href)) ? "page" as const : undefined);

export function AdminNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Painel" className="flex shrink-0 flex-col gap-1">
      {items.map(({ href, label, count = 0 }) => {
        const Icon = icons[href];
        return (
          <Link key={href} href={href} aria-current={isCurrent(path, href)}
            className="flex min-h-12 shrink-0 items-center gap-3 rounded-2xl! px-4 text-[0.95rem] text-muted hover:bg-[#f6f6f7] hover:text-ink aria-[current=page]:bg-peach aria-[current=page]:font-semibold aria-[current=page]:text-brand-dark">
            <Icon className="size-5.5" strokeWidth={1.8} aria-hidden />{label}
            {count > 0 && <span className="ml-auto rounded-full bg-brand px-2 text-sm font-semibold text-ink" aria-label={`${count} para analisar`}>{count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

const main = ["/admin", "/admin/servicos", "/admin/profissionais", "/admin/financeiro"];
/** Menu de baixo do painel no celular: quatro telas mais usadas e o resto em "Mais". */
export function AdminMenu({ items, name, role }: { items: NavItem[]; name: string; role: string }) {
  const path = usePathname(), [open, setOpen] = useState(false);
  const shown = items.filter((i) => main.includes(i.href)), rest = items.filter((i) => !main.includes(i.href)), waiting = rest.reduce((n, i) => n + (i.count ?? 0), 0);
  const cell = "group relative flex min-h-15 w-full flex-col items-center justify-center gap-0.5 text-[0.68rem] text-muted transition-transform active:scale-90 motion-reduce:transform-none aria-[current=page]:font-semibold aria-[current=page]:text-brand-dark";
  const pill = "relative rounded-full px-3 py-1 group-aria-[current=page]:bg-peach", dot = <span aria-hidden className="absolute right-1.5 top-0.5 size-2.5 rounded-full border-2 border-white bg-[#c62828]" />;
  return (
    <nav aria-label="Menu" className="fixed inset-x-0 bottom-0 z-20 border-t border-[#e3e8ee] bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="flex">
        {shown.map(({ href, label, count = 0 }) => { const Icon = icons[href]; return <li key={href} className="min-w-0 flex-1"><Link href={href} aria-current={isCurrent(path, href)} className={cell}><span className={pill}><Icon aria-hidden className="size-5.5" strokeWidth={1.8} />{count > 0 && dot}</span>{label}{count > 0 && <span className="sr-only">, {count} para analisar</span>}</Link></li>; })}
        <li className="min-w-0 flex-1"><button type="button" onClick={() => setOpen(true)} aria-current={rest.some((i) => isCurrent(path, i.href)) ? "page" : undefined} className={cell}><span className={pill}><Ellipsis aria-hidden className="size-5.5" strokeWidth={1.8} />{waiting > 0 && dot}</span>Mais{waiting > 0 && <span className="sr-only">, {waiting} para analisar</span>}</button></li>
      </ul>
      <Modal open={open} title="Mais opções" onClose={() => setOpen(false)}>
        <ul className="mt-3 grid grid-cols-3 gap-2.5">{rest.map(({ href, label, count = 0 }) => { const Icon = icons[href]; return <li key={href}><Link href={href} onClick={() => setOpen(false)} className="relative flex min-h-22 flex-col items-center justify-center gap-1.5 rounded-2xl bg-sheet text-sm font-medium active:bg-peach"><Icon aria-hidden className="size-6 text-brand-dark" strokeWidth={1.8} />{label}{count > 0 && <span className="absolute right-2 top-2 rounded-full bg-brand px-1.5 text-xs font-semibold text-ink" aria-label={`${count} para analisar`}>{count}</span>}</Link></li>; })}</ul>
        <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#e3e8ee] pt-3"><p className="min-w-0"><span className="block truncate font-semibold">{name}</span><span className="block text-sm text-muted">{role}</span></p><form action={signOut}><button className="flex min-h-11 items-center gap-2 font-medium text-red-800"><LogOut aria-hidden className="size-5" />Sair</button></form></div>
      </Modal>
    </nav>
  );
}
