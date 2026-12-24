"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function AccountNav() {
  const path = usePathname();
  return <nav aria-label="Minha conta" className="mx-auto flex max-w-5xl gap-1 px-4 pb-3">{[["/conta", "Cadastro"], ["/conta/extrato", "Extrato"]].map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className="flex min-h-11 items-center rounded-md px-4 font-medium aria-[current=page]:bg-brand aria-[current=page]:text-ink">{label}</Link>)}</nav>;
}
