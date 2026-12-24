"use client";
import { Inbox, LayoutDashboard } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function AdminNav({ canSeeContacts, newContacts }: { canSeeContacts: boolean; newContacts: number }) {
  const path = usePathname();
  const items = [
    { href: "/admin", label: "Dashboard", icon: LayoutDashboard, count: 0 },
    ...(canSeeContacts ? [{ href: "/admin/contatos", label: "Contatos", icon: Inbox, count: newContacts }] : []),
  ];
  return (
    <nav aria-label="Painel" className="flex gap-1 md:flex-col">
      {items.map(({ href, label, icon: Icon, count }) => (
        <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
          className="flex min-h-12 flex-1 items-center gap-3 rounded-md px-3 font-medium text-white hover:bg-white/10 aria-[current=page]:bg-brand aria-[current=page]:text-ink">
          <Icon className="size-5" aria-hidden />{label}
          {count > 0 && <span className="ml-auto rounded-full bg-white px-2 text-sm font-semibold text-ink" aria-label={`${count} novos`}>{count}</span>}
        </Link>
      ))}
    </nav>
  );
}
