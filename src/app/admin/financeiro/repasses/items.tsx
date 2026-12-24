"use client";
import { useState } from "react";
import { money } from "@/lib/format";

/** Serviços a pagar, com o total do que está marcado. */
export function PayoutItems({ items }: { items: { id: string; label: string; cents: number }[] }) {
  const [off, setOff] = useState<string[]>([]);
  return (
    <fieldset className="sm:col-span-2">
      <legend className="label">Serviços deste repasse</legend>
      {items.map((i) => <label key={i.id} className="flex min-h-11 items-center gap-3"><input type="checkbox" name="services" value={i.id} checked={!off.includes(i.id)} onChange={() => setOff((o) => (o.includes(i.id) ? o.filter((x) => x !== i.id) : [...o, i.id]))} className="size-5 shrink-0 accent-brand-dark" /><span className="grow">{i.label}</span><span className="tabular-nums">{money(i.cents)}</span></label>)}
      <p className="mt-2 flex justify-between border-t-2 border-ink pt-2 text-xl font-semibold"><span>Total do Pix</span><span className="tabular-nums">{money(items.reduce((t, i) => (off.includes(i.id) ? t : t + i.cents), 0))}</span></p>
    </fieldset>
  );
}
