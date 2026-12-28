import { Check, ChevronRight, CircleAlert } from "lucide-react";
import Link from "next/link";

export const ProgressBar = ({ value, max, label }: { value: number; max: number; label: string }) => <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className="h-2 overflow-hidden rounded-full bg-[#eceeef]"><div className="h-full rounded-full bg-brand" style={{ width: `${(value / max) * 100}%` }} /></div>;

type Step = { title: string; text: string; href: string; done: boolean };
/** Passos de entrada no aplicativo. Some quando tudo está feito. */
export function StartSteps({ title, intro, steps }: { title: string; intro: string; steps: Step[] }) {
  if (steps.every((s) => s.done)) return null;
  return (
    <section className="mt-5 bg-white p-5 sm:p-6">
      <h2>{title}</h2><p className="mb-4 mt-1 text-muted">{intro}</p>
      <ProgressBar value={steps.filter((s) => s.done).length} max={steps.length} label="Passos concluídos" />
      <ul className="mt-2 divide-y divide-line">{steps.map((s) => <li key={s.title}><Link href={s.href} className="flex items-center gap-3 py-4">{s.done ? <Check aria-label="Feito" className="size-6 shrink-0 text-[#0b6455]" /> : <CircleAlert aria-label="Falta fazer" className="size-6 shrink-0 text-brand-dark" />}<span className="min-w-0 flex-1"><span className="block font-semibold">{s.title}</span><span className="block text-muted">{s.text}</span></span><ChevronRight aria-hidden className="size-5 shrink-0" /></Link></li>)}</ul>
    </section>
  );
}
