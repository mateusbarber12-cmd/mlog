"use client";
import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";

/** Janela sobre a página. Fecha com Esc, no X ou por fora. */
export function Modal({ open, title, onClose, children, wide }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const d = ref.current!; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}
      className={`m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] overflow-y-auto rounded-3xl bg-white text-ink backdrop:bg-[#0c2a46]/50 ${wide ? "max-w-4xl" : "max-w-3xl"}`}>
      <div className="p-5 sm:p-8">
        <div className="flex items-start justify-between gap-4"><h2 id={id} className="text-2xl!">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="-mr-2 -mt-2 grid size-12 shrink-0 place-items-center rounded-full hover:bg-[#f3f3f3]"><X /></button></div>
        {open && children}
      </div>
    </dialog>
  );
}
