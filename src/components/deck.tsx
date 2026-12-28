"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Children, useRef, useState } from "react";

/** Cartões que passam para o lado no celular. A partir de telas médias, viram grade (desktop). Os filhos são <li>. */
export function Deck({ label, unit, desktop, children }: { label: string; unit: string; desktop: string; children: React.ReactNode }) {
  const box = useRef<HTMLUListElement>(null), [at, setAt] = useState(0), total = Children.count(children);
  const items = () => [...box.current!.children] as HTMLElement[];
  const go = (i: number) => { const el = items()[i]; box.current!.scrollTo({ left: el.offsetLeft - items()[0].offsetLeft, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
  const track = () => {
    const el = box.current!, first = items()[0].offsetLeft;
    // No fim da rolagem, o último cartão conta como atual mesmo sem encostar na margem.
    const near = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 && el.scrollLeft > 4 ? total - 1 : items().reduce((best, x, i, all) => (Math.abs(x.offsetLeft - first - el.scrollLeft) < Math.abs(all[best].offsetLeft - first - el.scrollLeft) ? i : best), 0);
    if (near !== at) setAt(near);
  };
  const arrow = "grid size-11 place-items-center rounded-full border border-[#d5d8db] bg-white disabled:opacity-35";
  return (
    <div data-swipe role="group" aria-roledescription="carrossel" aria-label={label}>
      <ul ref={box} onScroll={track} className={`no-bar relative -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto overscroll-x-contain px-4 max-md:[&>li]:shrink-0 max-md:[&>li]:snap-start ${total > 1 ? "max-md:[&>li]:w-[88%]" : "max-md:[&>li]:w-full"} md:mx-0 md:overflow-visible md:px-0 ${desktop}`}>{children}</ul>
      {total > 1 && (
        <div className="mt-3 flex items-center justify-between gap-3 md:hidden">
          <button type="button" aria-label={`${unit} anterior`} disabled={at === 0} onClick={() => go(at - 1)} className={arrow}><ChevronLeft aria-hidden className="size-5" /></button>
          {total <= 8 && <span aria-hidden className="flex gap-1.5">{Array.from({ length: total }, (_, i) => <span key={i} className={`h-2 rounded-full transition-all motion-reduce:transition-none ${i === at ? "w-6 bg-brand" : "w-2 bg-[#cfd3d6]"}`} />)}</span>}
          <span aria-live="polite" className={total <= 8 ? "sr-only" : "text-muted"}>{at + 1} de {total}</span>
          <button type="button" aria-label={`Próximo: ${unit.toLowerCase()}`} disabled={at === total - 1} onClick={() => go(at + 1)} className={arrow}><ChevronRight aria-hidden className="size-5" /></button>
        </div>
      )}
    </div>
  );
}
