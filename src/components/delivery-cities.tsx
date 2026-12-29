"use client";
import { ChevronDown, Search } from "lucide-react";
import { useId, useState } from "react";

export type City = { id: string; areas: string };
type Option = { value: string | number; label: string };
export const MAX_CITIES = 20;
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Cidades das entregas, em múltipla escolha, com os bairros de cada uma. */
export function DeliveryCities({ value, onChange, options }: { value: City[]; onChange: (v: City[]) => void; options: Option[] }) {
  const id = useId(), [open, setOpen] = useState(false), [find, setFind] = useState("");
  const name = (c: string) => options.find((o) => String(o.value) === c)?.label ?? "", has = (c: string) => value.some((x) => x.id === c);
  const toggle = (c: string) => onChange(has(c) ? value.filter((x) => x.id !== c) : [...value, { id: c, areas: "" }]);
  const term = plain(find.trim()), starts = (o: Option) => plain(o.label).startsWith(term), found = options.filter((o) => plain(o.label).includes(term)), list = [...found.filter(starts), ...found.filter((o) => !starts(o))], full = value.length >= MAX_CITIES;
  return (
    <div className="grid gap-4">
      <div role="group" aria-labelledby={`${id}-t`}>
        <span id={`${id}-t`} className="label">Cidades das entregas</span>
        <button type="button" aria-expanded={open} aria-controls={`${id}-l`} onClick={() => setOpen(!open)} className="field flex items-center justify-between gap-3 text-left">
          <span className={value.length ? "" : "text-muted"}>{value.length === 0 ? "Escolher uma ou mais cidades" : value.length === 1 ? name(value[0].id) : `${value.length} cidades escolhidas`}</span><ChevronDown aria-hidden className={`size-5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {open && (
          <div id={`${id}-l`} className="mt-2 rounded-2xl border border-[#dfe2e4] bg-white p-3">
            <div className="relative"><Search aria-hidden className="absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted" /><input type="search" aria-label="Buscar cidade" placeholder="Buscar cidade" value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} className="field pl-11!" /></div>
            <ul className="mt-2 max-h-64 overflow-y-auto">{list.map((o) => { const v = String(o.value); return (
              <li key={v}><label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-[#f3f3f3]"><input type="checkbox" className="size-5 accent-brand-dark" checked={has(v)} disabled={full && !has(v)} onChange={() => toggle(v)} />{o.label}</label></li>); })}</ul>
            {list.length === 0 && <p className="p-2 text-muted">Nenhuma cidade encontrada.</p>}
            {full && <p className="p-2 text-sm text-muted">O máximo é de {MAX_CITIES} cidades por carga.</p>}
            <button type="button" onClick={() => { setOpen(false); setFind(""); }} className="btn-line mt-2">Pronto</button>
          </div>)}
      </div>
      {value.length > 0 && <div className="grid gap-4 sm:grid-cols-2">{value.map((c) => (
        <div key={c.id} className={value.length === 1 ? "sm:col-span-2" : ""}><label className="label" htmlFor={`${id}-${c.id}`}>{value.length === 1 ? "Bairros das entregas" : `Bairros em ${name(c.id).split("/")[0]} (opcional)`}</label>
          <input id={`${id}-${c.id}`} required={value.length === 1} minLength={value.length === 1 ? 3 : undefined} maxLength={value.length === 1 ? 500 : 200} placeholder={value.length === 1 ? "Cabula, Pernambués, Brotas" : "Centro"} className="field" value={c.areas} onChange={(e) => onChange(value.map((x) => (x.id === c.id ? { ...x, areas: e.target.value } : x)))} /></div>))}</div>}
    </div>
  );
}
