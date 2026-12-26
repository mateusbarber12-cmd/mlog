"use client";
import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { matches } from "@/lib/search";
import { toggle } from "../actions";

const LIMIT = 24;

export function List({ table, rows }: { table: string; rows: { id: number; name: string; active: boolean; note?: string | null }[] }) {
  const [query, setQuery] = useState(""), long = rows.length > LIMIT;
  const found = rows.filter((x) => matches(x.name, query)), shown = long ? found.slice(0, LIMIT) : found;
  return (
    <>
    {long && <div className="mb-3 max-w-md"><label className="label" htmlFor={`busca-${table}`}>Buscar entre {rows.length}</label><input id={`busca-${table}`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} className="field" /></div>}
    <ul className="grid gap-x-10 md:grid-cols-2">
      {shown.map((x) => (
        <li key={x.id} className="flex items-center justify-between gap-3 border-b border-line py-2">
          <div><p className="font-medium">{x.name}</p><p className="text-sm text-muted">{x.active ? "Ativo" : "Inativo"}{x.note ? ` · ${x.note}` : ""}</p></div>
          <ActionForm action={toggle} button={x.active ? "Desativar" : "Ativar"} className="hidden"><input type="hidden" name="table" value={table} /><input type="hidden" name="id" value={x.id} /><input type="hidden" name="active" value={String(!x.active)} /></ActionForm>
        </li>
      ))}
    </ul>
    {long && <p role="status" className="mt-3 text-muted">{found.length ? `Mostrando ${shown.length} de ${found.length}.` : "Nenhum resultado."}</p>}
    </>
  );
}
