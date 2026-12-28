import { Check, ChevronRight, type LucideIcon } from "lucide-react";
import Link from "next/link";

export const ProgressBar = ({ value, max, label }: { value: number; max: number; label: string }) => <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className="h-2 overflow-hidden rounded-full bg-[#eceeef]"><div className="h-full rounded-full bg-brand" style={{ width: `${(value / max) * 100}%` }} /></div>;

export type Step = { title: string; text: string; href: string; done: boolean; icon: LucideIcon };
/** Passos de entrada no aplicativo. Some quando tudo está feito. */
export function StartSteps({ title, intro, steps }: { title: string; intro: string; steps: Step[] }) {
  const next = steps.find((s) => !s.done);
  if (!next) return null;
  const done = steps.filter((s) => s.done).length;
  return (
    <section className="mb-7">
      <div className="flex items-baseline justify-between gap-3"><h2>{title}</h2><span className="shrink-0 text-muted tabular-nums">{done} de {steps.length}</span></div>
      <p className="mb-4 mt-1 text-muted">{intro}</p>
      <ProgressBar value={done} max={steps.length} label="Passos concluídos" />
      <ul className="mt-4 grid gap-3 md:grid-cols-2">{steps.map((s) => (
        <li key={s.title}><Link href={s.href} className={`flex h-full min-h-22 items-center gap-4 rounded-3xl p-4 transition-transform active:scale-[.98] motion-reduce:transform-none ${s.done ? "bg-[#e3f3ee]" : "bg-white"}`}>
          <span className={`grid size-14 shrink-0 place-items-center rounded-2xl ${s.done ? "bg-[#c5e6db] text-[#0b6455]" : "bg-peach text-brand-dark"}`}><s.icon aria-hidden className="size-7" strokeWidth={1.7} /></span>
          <span className="min-w-0 flex-1"><span className="block font-semibold">{s.title}</span><span className="block text-muted">{s.text}</span></span>
          {s.done ? <Check aria-label="Feito" className="size-6 shrink-0 text-[#0b6455]" /> : <ChevronRight aria-label="Falta fazer" className="size-5 shrink-0" />}
        </Link></li>
      ))}</ul>
      <Link href={next.href} className="btn-main mt-5 w-full sm:w-auto">Continuar: {next.title}</Link>
    </section>
  );
}
