"use client";
import { Children, useRef, useState } from "react";

/** Cartões que passam para o lado no celular. A partir de telas médias, viram grade (desktop). Os filhos são <li>. */
export function Deck({ label, unit, desktop, children }: { label: string; unit: string; desktop: string; children: React.ReactNode }) {
  const box = useRef<HTMLUListElement>(null), [at, setAt] = useState(0), total = Children.count(children);
  const items = () => [...box.current!.children] as HTMLElement[];
  const track = () => {
    const el = box.current!, first = items()[0].offsetLeft;
    // No fim da rolagem, o último cartão conta como atual mesmo sem encostar na margem.
    const near = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 && el.scrollLeft > 4 ? total - 1 : items().reduce((best, x, i, all) => (Math.abs(x.offsetLeft - first - el.scrollLeft) < Math.abs(all[best].offsetLeft - first - el.scrollLeft) ? i : best), 0);
    if (near !== at) setAt(near);
  };
  return (
    <div data-swipe role="group" aria-roledescription="carrossel" aria-label={label}>
      <ul ref={box} onScroll={track} className={`no-bar relative -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto overscroll-x-contain px-4 max-md:[&>li]:shrink-0 max-md:[&>li]:snap-start ${total > 1 ? "max-md:[&>li]:w-[88%]" : "max-md:[&>li]:w-full"} md:mx-0 md:overflow-visible md:px-0 ${desktop}`}>{children}</ul>
      {total > 1 && (
        <div className="mt-3 flex justify-center md:hidden">
          <span aria-hidden className="flex gap-1.5">{Array.from({ length: total }, (_, i) => <span key={i} className={`h-2 rounded-full transition-all motion-reduce:transition-none ${i === at ? "w-6 bg-brand" : "w-2 bg-[#cfd3d6]"}`} />)}</span>
          <span aria-live="polite" className="sr-only">{unit} {at + 1} de {total}</span>
        </div>
      )}
    </div>
  );
}
