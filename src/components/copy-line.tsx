"use client";
import { useState } from "react";

/** Um dado com botão de copiar, para colar no emissor da nota. */
export function CopyLine({ label, value, copy = value }: { label: string; value: string; copy?: string }) {
  const [state, setState] = useState<"" | "ok" | "fail">("");
  const run = async () => {
    try { await navigator.clipboard.writeText(copy); setState("ok"); } catch { setState("fail"); }
    setTimeout(() => setState(""), 2500);
  };
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[#e3e3e3] py-2 last:border-0">
      <div className="min-w-0"><dt className="text-sm text-muted">{label}</dt><dd className="font-medium break-words select-all">{value}</dd></div>
      <button type="button" onClick={run} aria-label={`Copiar ${label}`} className="min-h-11 shrink-0 rounded-full border border-[#cfcfcf] bg-white px-4 text-sm font-medium"><span aria-live="polite">{state === "ok" ? "Copiado" : state === "fail" ? "Selecione" : "Copiar"}</span></button>
    </div>
  );
}
