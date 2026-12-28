"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [["", "Taxas"], ["/condicoes", "Condições"], ["/contrato", "Contrato"], ["/minimos", "Valores mínimos"], ["/piso", "Piso da ANTT"], ["/cadastros", "Modalidades, veículos e regiões"]];
export function Tabs() {
  const path = usePathname();
  return (
    <nav aria-label="Configurações" className="mt-5 flex gap-1 overflow-x-auto">
      {tabs.map(([p, label]) => {
        const href = `/admin/configuracoes${p}`;
        return <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className="flex min-h-11 shrink-0 items-center rounded-md px-4 font-medium aria-[current=page]:bg-[#0c2a46] aria-[current=page]:text-white">{label}</Link>;
      })}
    </nav>
  );
}
