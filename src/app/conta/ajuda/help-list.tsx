"use client";
import { ChevronDown, Info } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { WhatsappLink } from "@/components/whatsapp";
import { help } from "@/lib/help";

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export function HelpList() {
  const [term, setTerm] = useState(""), words = plain(term).split(/\s+/).filter(Boolean);
  const found = help.filter((h) => { const t = plain([h.q, h.a, h.group, h.note, ...(h.steps ?? [])].join(" ")); return words.every((w) => t.includes(w)); });
  return (
    <>
      <label className="mt-5 block"><span className="label">Qual é a sua dúvida?</span><input type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Ex.: pagamento" className="field" /></label>
      <p role="status" className="sr-only">{term ? `${found.length} respostas encontradas` : ""}</p>
      {!found.length && <p className="mt-5 bg-white p-6">Nenhuma resposta para esta busca. Tente outra palavra ou fale com a Mlog.</p>}
      {[...new Set(found.map((h) => h.group))].map((g) => (
        <section key={g} className="mt-7"><h2>{g}</h2>
          <ul className="mt-3 divide-y divide-line bg-white px-5">{found.filter((h) => h.group === g).map((h) => (
            <li key={h.q}><details className="group"><summary className="flex min-h-15 cursor-pointer list-none items-center justify-between gap-4 py-3 font-medium [&::-webkit-details-marker]:hidden">{h.q}<ChevronDown aria-hidden className="size-5 shrink-0 group-open:rotate-180" /></summary>
              <div className="pb-6"><p>{h.a}</p>
                {h.steps && <ol className="mt-4 grid gap-3">{h.steps.map((s, i) => <li key={s} className="flex gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-peach text-sm font-semibold text-brand-dark">{i + 1}</span><span className="pt-1">{s}</span></li>)}</ol>}
                {h.note && <p className="mt-4 flex gap-3 rounded-2xl bg-[#f6f6f7] p-4"><Info aria-hidden className="size-5 shrink-0 text-brand-dark" />{h.note}</p>}
                <div className="mt-5 flex flex-wrap items-center gap-3">{h.link && <Link href={h.link[0]} className="btn-dark">{h.link[1]}</Link>}<WhatsappLink text={`Olá! Li a ajuda "${h.q}" no Mlog Conecta e ainda tenho dúvida.`}>Ainda tenho dúvida</WhatsappLink></div></div></details></li>))}</ul></section>))}
    </>
  );
}
