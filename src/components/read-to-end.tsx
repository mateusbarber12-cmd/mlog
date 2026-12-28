"use client";
import { useCallback, useState } from "react";

/** Libera o aceite só quando a pessoa chega ao fim do texto. */
export function ReadToEnd({ text, children }: { text: React.ReactNode; children?: React.ReactNode }) {
  const [read, setRead] = useState(false);
  const check = useCallback((e: HTMLElement | null) => { if (e && e.scrollHeight - e.scrollTop - e.clientHeight < 24) setRead(true); }, []);
  return (
    <>
      <div ref={check} onScroll={(e) => check(e.currentTarget)} tabIndex={0} role="region" aria-label="Texto do contrato" className="max-h-[60dvh] overflow-y-auto rounded-2xl border border-[#dfe2e4] p-5 sm:p-7">{text}</div>
      {children && <div className="mt-5"><p role="status" className="mb-4 font-medium">{read ? "Leitura concluída. Você já pode aceitar." : "Role o texto até o final para liberar o aceite."}</p><fieldset disabled={!read} className={read ? "" : "opacity-60"}>{children}</fieldset></div>}
    </>
  );
}
