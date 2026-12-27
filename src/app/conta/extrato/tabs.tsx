"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function FinanceTabs() {
  const path = usePathname();
  return <nav aria-label="Finanças" className="mt-5 flex gap-6 border-b border-[#dfe2e4]">{[["/conta/extrato", "Extrato"], ["/conta/extrato/saldo", "Saldo pré-pago"]].map(([h, l]) =>
    <Link key={h} href={h} aria-current={path === h ? "page" : undefined} className="tab flex min-h-12 items-center border-b-3 border-transparent font-medium text-muted aria-[current=page]:border-brand aria-[current=page]:font-semibold aria-[current=page]:text-ink">{l}</Link>)}</nav>;
}
