"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function AccountNav({ professional, unread }: { professional: boolean; unread: number }) {
  const path = usePathname();
  const items: [string, string][] = [...(professional ? [["/conta/ofertas", "Ofertas"] as [string, string]] : []), ["/conta/servicos", "Serviços"], ["/conta/extrato", "Extrato"], ...(professional ? [] : [["/conta/relatorios", "Relatórios"] as [string, string]]), ["/conta/avisos", "Avisos"], ["/conta", "Cadastro"]];
  return (
    <nav aria-label="Minha conta" className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-3 pb-3">
      {items.map(([href, label]) => <Link key={href} href={href} aria-current={(href === "/conta" ? path === href : path.startsWith(href)) ? "page" : undefined} className="flex min-h-11 shrink-0 items-center rounded-md px-3 font-medium aria-[current=page]:bg-brand aria-[current=page]:text-ink">{label}{href === "/conta/avisos" && unread > 0 && <span className="ml-2 rounded-full bg-white px-2 text-sm font-semibold text-ink" aria-label={`${unread} não lidos`}>{unread}</span>}</Link>)}
    </nav>
  );
}
