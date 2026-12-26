"use client";
import { X } from "lucide-react";
import { useState } from "react";
import { matches } from "@/lib/search";

type City = { id: number; name: string };
const RESULTS = 12, CHIPS = 40;

/** Escolha de cidades por busca. As escolhidas vão no formulário como "regions". */
export function CityPicker({ cities, initial }: { cities: City[]; initial: number[] }) {
  const [chosen, setChosen] = useState(() => new Set(initial)), [query, setQuery] = useState("");
  const set = (id: number, on: boolean) => setChosen((old) => { const next = new Set(old); if (on) next.add(id); else next.delete(id); return next; });
  const found = query.trim() ? cities.filter((c) => matches(c.name, query)) : [];
  const mine = cities.filter((c) => chosen.has(c.id)), all = mine.length === cities.length;
  return (
    <>
      {mine.map((c) => <input key={c.id} type="hidden" name="regions" value={c.id} />)}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn-line" disabled={all} onClick={() => setChosen(new Set(cities.map((c) => c.id)))}>Atendo toda a Bahia</button>
        {mine.length > 0 && <button type="button" className="min-h-12 px-3 underline" onClick={() => setChosen(new Set())}>Limpar escolha</button>}
      </div>
      <div className="mt-5 max-w-md">
        <label className="label" htmlFor="busca-cidade">Ou busque por cidade</label>
        <input id="busca-cidade" type="search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} className="field" />
      </div>
      {found.length > 0 && <div className="mt-2 grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
        {found.slice(0, RESULTS).map((c) => <label key={c.id} className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={chosen.has(c.id)} onChange={(e) => set(c.id, e.target.checked)} className="size-5 accent-brand-dark" />{c.name}</label>)}
      </div>}
      {query.trim() && (!found.length || found.length > RESULTS) && <p className="mt-2 text-muted">{found.length ? "Digite mais letras para ver as outras cidades." : "Nenhuma cidade encontrada."}</p>}
      <p role="status" className="mt-5 font-medium">{all ? `Todas as ${cities.length} cidades escolhidas` : mine.length ? `${mine.length} ${mine.length === 1 ? "cidade escolhida" : "cidades escolhidas"}` : "Nenhuma cidade escolhida"}</p>
      {mine.length > 0 && mine.length <= CHIPS && <ul className="mb-5 mt-2 flex flex-wrap gap-2">
        {mine.map((c) => <li key={c.id}><button type="button" onClick={() => set(c.id, false)} aria-label={`Remover ${c.name}`} className="flex min-h-11 items-center gap-2 rounded-full bg-soft px-4">{c.name}<X aria-hidden className="size-4" /></button></li>)}
      </ul>}
    </>
  );
}
