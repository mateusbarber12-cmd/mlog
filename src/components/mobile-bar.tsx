"use client";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { adminScreen, companyScreen } from "@/app/conta/tabs";

/** Barra do topo no celular para o painel da empresa e o da Mlog: título curto, seta de voltar e ações à direita. No computador não aparece. */
export function MobileBar({ panel, name, company, children }: { panel: "company" | "admin"; name?: string; company?: string; children?: React.ReactNode }) {
  const path = usePathname(), s = panel === "admin" ? adminScreen(path) : companyScreen(path), home = panel === "company" && path === "/conta/inicio";
  return (
    <header data-titled={s.own ? undefined : ""} className="sticky top-[env(safe-area-inset-top)] z-20 bg-[#0c2a46] text-white lg:hidden">
      <div className="flex min-h-15 items-center gap-1 pl-4 pr-1.5">
        {!home && s.back && <Link href={s.back} aria-label="Voltar" className="-ml-3 grid size-11 shrink-0 place-items-center rounded-full active:bg-white/15"><ChevronLeft aria-hidden className="size-6.5" /></Link>}
        {home ? <Link href="/conta" className="flex min-w-0 flex-1 items-center gap-3 py-1.5"><span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-white font-semibold text-[#0c2a46]">{company?.[0]?.toUpperCase()}</span><span className="min-w-0"><span className="block truncate text-lg font-semibold leading-tight">Olá, {name}</span><span className="block truncate text-sm text-[#dbe4ec]">{company}</span></span></Link>
          : <p className="min-w-0 flex-1 truncate text-lg font-semibold">{s.title}</p>}
        {children}
      </div>
    </header>
  );
}
