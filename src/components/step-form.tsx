"use client";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import type { FormState } from "@/lib/parse";

/** Confere os dígitos na própria etapa. O banco confere de novo ao salvar. */
function validCpf(v: string) {
  const d = v.replace(/\D/g, "");
  return d.length === 11 && !/^(\d)\1+$/.test(d) && [9, 10].every((n) => ([...d.slice(0, n)].reduce((t, x, i) => t + +x * (n + 1 - i), 0) * 10) % 11 % 10 === +d[n]);
}

export type FormStep = { title: string; intro?: string; content: React.ReactNode; /** Só aparece se alguma destas funções estiver marcada. */ kinds?: string[]; /** Aviso quando nenhuma função foi marcada nesta etapa. */ needKind?: string };

/** Cadastro em etapas: uma tela por vez, com barra de progresso. Tudo é enviado junto, no fim. */
export function StepForm({ action, steps, button }: { action: (s: FormState, f: FormData) => Promise<FormState>; steps: FormStep[]; button: string }) {
  const [state, run, pending] = useActionState(action, {});
  const [at, setAt] = useState(0), [motion, setMotion] = useState(""), [kinds, setKinds] = useState<string[]>([]), [missing, setMissing] = useState("");
  const form = useRef<HTMLFormElement>(null), moved = useRef(false);
  const path = steps.map((_, i) => i).filter((i) => !steps[i].kinds || steps[i].kinds.some((k) => kinds.includes(k)));
  const place = path.indexOf(at), last = place === path.length - 1;
  useEffect(() => {
    if (!moved.current) return;
    form.current!.scrollIntoView({ block: "start" });
    form.current!.querySelector<HTMLElement>(`[data-step="${at}"] h2`)?.focus({ preventScroll: true });
  }, [at]);
  const go = (to: number, isBack: boolean) => { moved.current = true; setMissing(""); setMotion(isBack ? "step-back" : "step-next"); setAt(to); };
  const forward = () => {
    const box = form.current!.querySelector(`[data-step="${at}"]`)!;
    const doc = box.querySelector<HTMLInputElement>("[name=cpf]");
    doc?.setCustomValidity(doc.value && !validCpf(doc.value) ? "Confira os números do CPF." : "");
    const wrong = [...box.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select")].find((f) => !f.checkValidity());
    if (wrong) { wrong.reportValidity(); return; }
    if (steps[at].needKind && !kinds.length) { setMissing(steps[at].needKind); return; }
    if (!last) { go(path[place + 1], false); return; }
    const data = new FormData(form.current!);
    startTransition(() => run(data));
  };
  return (
    <form ref={form} noValidate className="scroll-mt-4" onSubmit={(e) => { e.preventDefault(); if (!pending) forward(); }}
      onChange={() => setKinds(new FormData(form.current!).getAll("kinds").map(String))}>
      <div className="flex min-h-11 items-center gap-3">
        {place > 0 && <button type="button" aria-label="Voltar uma etapa" onClick={() => go(path[place - 1], true)} className="-ml-2 grid size-11 shrink-0 place-items-center rounded-full"><ArrowLeft aria-hidden className="size-6" /></button>}
        <div role="progressbar" aria-label="Etapas do cadastro" aria-valuemin={1} aria-valuemax={path.length} aria-valuenow={place + 1} className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#e6e8ea]"><div className="h-full rounded-full bg-brand transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${((place + 1) / path.length) * 100}%` }} /></div>
        <span aria-hidden className="text-sm text-muted tabular-nums">{place + 1} de {path.length}</span>
      </div>
      <div className="-mx-3 overflow-x-clip px-3 pb-1">
        {steps.map((s, i) => (
          <section key={s.title} data-step={i} hidden={i !== at} aria-label={s.title} className={motion}>
            <h2 tabIndex={-1} className="mt-4 text-2xl outline-none">{s.title}</h2>{s.intro && <p className="mt-1 text-muted">{s.intro}</p>}
            <div className="mt-5">{s.content}</div>
          </section>
        ))}
      </div>
      {missing && <p role="alert" className="mt-4 font-medium text-red-800">{missing}</p>}
      {!pending && state.error && last && <p role="alert" className="mt-4 font-medium text-red-800">{state.error}</p>}
      <button disabled={pending} className="btn-main mt-6 w-full disabled:opacity-60 sm:w-auto sm:min-w-60">{pending ? "Aguarde…" : last ? button : "Avançar"}{!last && <ChevronRight aria-hidden className="size-5" />}</button>
    </form>
  );
}
