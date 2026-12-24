"use client";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Logo } from "./logo";

const links = [
  ["/para-empresas", "Para empresas"],
  ["/para-profissionais", "Para motoristas e ajudantes"],
  ["/contato", "Contato"],
  ["/login", "Entrar"],
] as const;

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <div className="wrap flex min-h-18 items-center justify-between gap-6">
        <Link href="/" onClick={() => setOpen(false)}><Logo /></Link>
        <button type="button" className="grid size-12 place-items-center lg:hidden" aria-expanded={open} aria-controls="menu"
          aria-label={open ? "Fechar menu" : "Abrir menu"} onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
        <nav id="menu" aria-label="Principal"
          className={`${open ? "flex" : "hidden"} absolute inset-x-0 top-full flex-col border-b border-line bg-white px-4 pb-4 lg:static lg:flex lg:flex-row lg:items-center lg:gap-7 lg:border-0 lg:p-0`}>
          {links.map(([href, label]) => (
            <Link key={href} href={href} onClick={() => setOpen(false)} className="flex min-h-12 items-center whitespace-nowrap font-medium hover:text-brand-dark">{label}</Link>
          ))}
          <Link href="/contato?perfil=empresa" onClick={() => setOpen(false)} className="btn-main">Tenho carga</Link>
        </nav>
      </div>
    </header>
  );
}
