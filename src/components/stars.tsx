"use client";
import { Star } from "lucide-react";
import { useState } from "react";

const words = ["", "Muito ruim", "Ruim", "Regular", "Bom", "Muito bom"];
/** Escolha de 1 a 5 estrelas. São botões de opção, então funciona com teclado e leitor de tela. */
export function StarInput() {
  const [n, setN] = useState(0);
  return (
    <fieldset><legend className="label">Nota para o profissional</legend>
      <div className="flex items-center gap-1">{[1, 2, 3, 4, 5].map((v) => (
        <label key={v} className="grid size-11 cursor-pointer place-items-center rounded-full has-focus-visible:outline-2 has-focus-visible:outline-brand-dark"><input type="radio" name="rating" value={v} checked={n === v} onChange={() => setN(v)} className="sr-only" /><span className="sr-only">{`${v} de 5, ${words[v]}`}</span><Star aria-hidden className={`size-8 ${v <= n ? "fill-brand text-brand" : "text-[#8a8f94]"}`} strokeWidth={1.6} /></label>
      ))}</div>
      <p aria-hidden className="min-h-6 text-sm text-muted">{words[n] || "Toque nas estrelas"}</p>
    </fieldset>
  );
}
export const Stars = ({ value }: { value: number }) => <span role="img" aria-label={`${value} de 5 estrelas`} className="inline-flex">{[1, 2, 3, 4, 5].map((v) => <Star key={v} aria-hidden className={`size-5 ${v <= value ? "fill-brand text-brand" : "text-[#b9bdc1]"}`} strokeWidth={1.6} />)}</span>;
