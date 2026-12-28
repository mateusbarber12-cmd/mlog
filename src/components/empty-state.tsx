import type { LucideIcon } from "lucide-react";

/** Tela sem itens: símbolo, explicação e o próximo passo. */
export function EmptyState({ icon: Icon, title, text, tips, children }: { icon: LucideIcon; title: string; text: string; tips?: [LucideIcon, string, string][]; children?: React.ReactNode }) {
  return (
    <section className="mx-auto mt-8 max-w-md text-center">
      <span className="mx-auto grid size-18 place-items-center rounded-full bg-peach text-brand-dark"><Icon aria-hidden className="size-8" strokeWidth={1.6} /></span>
      <h2 className="mt-4">{title}</h2><p className="mx-auto mt-2 max-w-xs text-muted">{text}</p>
      {tips && <ul className="mt-7 grid gap-5 text-left">{tips.map(([T, t, d]) => <li key={t} className="flex items-center gap-4"><span className="card grid size-11 shrink-0 place-items-center"><T aria-hidden className="size-5" strokeWidth={1.8} /></span><span><span className="block font-semibold">{t}</span><span className="block text-muted">{d}</span></span></li>)}</ul>}
      {children && <div className="mt-8 [&>*]:w-full">{children}</div>}
    </section>
  );
}
