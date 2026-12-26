"use client";
import { Bell, Briefcase, ChartColumn, ClipboardList, House, Search, UserRound, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const professionalItems: [string, string, LucideIcon][] = [["/conta/inicio", "Início", House], ["/conta/ofertas", "Ofertas", Search], ["/conta/servicos", "Serviços", Briefcase], ["/conta/extrato", "Ganhos", Wallet], ["/conta", "Perfil", UserRound]];
const companyItems: [string, string, LucideIcon][] = [["/conta/servicos", "Serviços", ClipboardList], ["/conta/extrato", "Extrato", Wallet], ["/conta/relatorios", "Relatórios", ChartColumn], ["/conta", "Cadastro", UserRound]];

/** No celular fica fixo embaixo, como em um aplicativo. No computador, vira uma linha no topo. */
export function AccountNav({ professional }: { professional: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Minha conta" className="fixed inset-x-0 bottom-0 z-20 border-t border-[#e6e6e6] bg-white pb-[env(safe-area-inset-bottom)] md:static md:border-t-0 md:pb-3">
      <ul className="mx-auto flex max-w-5xl md:gap-1 md:px-4">
        {(professional ? professionalItems : companyItems).map(([href, label, Icon]) => (
          <li key={href} className="flex-1 md:flex-none">
            <Link href={href} aria-current={(href === "/conta" ? path === href : path.startsWith(href)) ? "page" : undefined}
              className="group flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs text-muted aria-[current=page]:font-semibold aria-[current=page]:text-brand-dark md:min-h-11 md:flex-row md:gap-2 md:rounded-full md:px-4 md:text-base md:aria-[current=page]:bg-peach">
              <span className="rounded-full px-4 py-1 group-aria-[current=page]:bg-peach md:p-0"><Icon aria-hidden className="size-5.5 md:size-5" strokeWidth={1.8} /></span>{label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function NoticeBell({ unread }: { unread: number }) {
  return (
    <Link href="/conta/avisos" aria-label={unread ? `Avisos, ${unread} não ${unread === 1 ? "lido" : "lidos"}` : "Avisos"} className="relative grid size-12 place-items-center rounded-full hover:bg-[#f3f3f3]">
      <Bell aria-hidden strokeWidth={1.8} />{unread > 0 && <span aria-hidden className="absolute right-1 top-1 grid min-w-5 place-items-center rounded-full bg-brand px-1 text-xs font-semibold leading-5">{unread > 9 ? "9+" : unread}</span>}
    </Link>
  );
}
