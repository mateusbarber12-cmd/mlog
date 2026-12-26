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
] as const;

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <header className="sticky top-0 z-20 border-b border-[#eeeeee] bg-white" onKeyDown={(e) => e.key === "Escape" && close()}>
      <div className="wrap relative flex min-h-18 items-center justify-between gap-6">
        <Link href="/" onClick={close}><Logo className="h-11" /></Link>
        <button type="button" className="-mr-3 grid size-12 place-items-center lg:hidden" aria-expanded={open} aria-controls="menu"
          aria-label={open ? "Fechar menu" : "Abrir menu"} onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
        <nav id="menu" aria-label="Principal"
          className={`${open ? "flex" : "hidden"} absolute inset-x-0 top-full flex-col border-b border-[#eeeeee] bg-white px-4 pb-6 sm:px-6 lg:static lg:flex lg:flex-row lg:items-center lg:gap-6 lg:border-0 lg:p-0`}>
          {links.map(([href, label]) => (
            <Link key={href} href={href} onClick={close} className="flex min-h-12 items-center whitespace-nowrap text-[0.95rem] hover:text-brand-dark">{label}</Link>
          ))}
          <Link href="/login" onClick={close} className="flex min-h-12 items-center text-[0.95rem] font-medium hover:text-brand-dark">Entrar</Link>
          <div className="flex flex-col gap-3 max-lg:mt-3 lg:flex-row"><Link href="/criar-conta?perfil=empresa" onClick={close} className="btn-line whitespace-nowrap px-5!">Quero contratar</Link>
          <Link href="/criar-conta?perfil=profissional" onClick={close} className="btn-main whitespace-nowrap px-5!">Quero trabalhar</Link></div>
        </nav>
      </div>
    </header>
  );
}
