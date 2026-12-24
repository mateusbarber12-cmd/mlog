"use client";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Logo } from "./logo";

const links = [
  ["/para-empresas", "Para empresas"],
  ["/para-profissionais", "Para profissionais"],
  ["/sobre", "Sobre nós"],
  ["/contato", "Contato"],
  ["/login", "Entrar"],
] as const;

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-20 lg:top-3 lg:px-6" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <div className="relative mx-auto flex min-h-18 w-full max-w-6xl items-center justify-between gap-6 bg-white px-4 shadow-[0_2px_10px_rgb(36_40_44/0.14)] sm:px-6 lg:rounded-2xl lg:px-7">
        <Link href="/" onClick={() => setOpen(false)}><Logo /></Link>
        <button type="button" className="grid size-12 place-items-center lg:hidden" aria-expanded={open} aria-controls="menu"
          aria-label={open ? "Fechar menu" : "Abrir menu"} onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
        <nav id="menu" aria-label="Principal"
          className={`${open ? "flex" : "hidden"} absolute inset-x-0 top-full flex-col border-b border-line bg-white px-4 pb-4 lg:static lg:flex lg:flex-row lg:items-center lg:gap-5 lg:border-0 lg:p-0`}>
          {links.map(([href, label]) => (
            <Link key={href} href={href} onClick={() => setOpen(false)} className="flex min-h-12 items-center whitespace-nowrap font-medium hover:text-brand-dark">{label}</Link>
          ))}
          <Link href="/criar-conta?perfil=empresa" onClick={() => setOpen(false)} className="btn-line whitespace-nowrap max-lg:mt-2">Quero contratar</Link>
          <Link href="/criar-conta?perfil=profissional" onClick={() => setOpen(false)} className="btn-main whitespace-nowrap max-lg:mt-3">Quero ser motorista</Link>
        </nav>
      </div>
    </header>
  );
}
