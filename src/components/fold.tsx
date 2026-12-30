"use client";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef } from "react";

/** Seção que abre e fecha. Quem chega pelo endereço dela, como em #cidades, já a encontra aberta. */
export function Fold({ id, title, intro, open, children }: { id?: string; title: string; intro?: string; open?: boolean; children: React.ReactNode }) {
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const show = () => { if (id && location.hash === `#${id}` && box.current) { box.current.open = true; box.current.scrollIntoView(); } };
    show();
    addEventListener("hashchange", show);
    return () => removeEventListener("hashchange", show);
  }, [id]);
  return (
    <details ref={box} id={id} open={open} className="card group/fold mt-3 scroll-mt-20 px-4">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden"><h2 className="min-w-0 flex-1">{title}</h2><ChevronDown aria-hidden className="size-5 shrink-0 text-muted transition-transform group-open/fold:rotate-180 motion-reduce:transition-none" /></summary>
      <div className="pb-5">{intro && <p className="mb-4 text-muted">{intro}</p>}{children}</div>
    </details>
  );
}
