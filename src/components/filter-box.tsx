"use client";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { useState } from "react";

/** Filtros sempre à vista no computador e atrás de um botão no celular, para a lista aparecer primeiro. */
export function FilterBox({ active, children }: { active: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-3 flex min-h-11 w-full items-center gap-2 rounded-xl border border-[#e3e8ee] bg-white px-4 font-medium lg:hidden"><SlidersHorizontal aria-hidden className="size-4.5 text-brand-dark" />Filtros{active > 0 && <span className="rounded-full bg-peach px-2 text-brand-dark">{active === 1 ? "1 ativo" : `${active} ativos`}</span>}<ChevronDown aria-hidden className={`ml-auto size-4.5 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} /></button>
      <div className={`mt-3 bg-white p-5 lg:mt-4 ${open ? "" : "max-lg:hidden"}`}>{children}</div>
    </>
  );
}
