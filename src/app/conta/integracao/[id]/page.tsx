import { Check } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { CourseVideo } from "@/components/course-video";
import { ProgressBar } from "@/components/start-steps";
import { answerLesson } from "../actions";
import { loadStart } from "../../start";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { lessons, done } = await loadStart(), i = lessons.findIndex((l) => l.id === id), l = lessons[i];
  if (!l) notFound();
  const next = lessons[i + 1];
  return (
    <article className="mx-auto max-w-2xl">
      <Link href="/conta/integracao" className="inline-flex min-h-11 items-center underline underline-offset-4">Todas as lições</Link>
      <p className="mb-2 mt-2 text-muted">Lição {i + 1} de {lessons.length}</p>
      <ProgressBar value={i + 1} max={lessons.length} label="Lição atual" />
      <h1 className="mt-6">{l.title}</h1>
      <CourseVideo key={id} file={`integracao-${id}`} title={l.title} className="mx-auto mt-5 max-w-[20rem]" />
      <ul className="mt-5 grid gap-4 bg-white p-5 sm:p-7">{l.points.map((x) => <li key={x} className="flex gap-3"><Check aria-hidden className="mt-0.5 size-5 shrink-0 text-[#0b6455]" /><span>{x}</span></li>)}</ul>
      <section className="mt-4 bg-white p-5 sm:p-7">
        {done.has(id) ? <><h2>Lição concluída</h2><p className="mt-2">{l.why}</p><Link href={next ? `/conta/integracao/${next.id}` : "/conta/integracao"} className="btn-main mt-5 max-sm:w-full">{next ? "Próxima lição" : "Ver todas"}</Link></>
          : <ActionForm key={id} action={answerLesson} button="Responder" tone="btn-main" className="grid"><input type="hidden" name="lesson" value={id} />
            <fieldset><legend className="text-lg font-semibold">{l.question}</legend><div className="mt-4 grid gap-3">{l.options.map((o, n) => <label key={o} className="flex min-h-13 cursor-pointer items-center gap-3 rounded-2xl border border-[#cfd3d6] px-4 py-2 has-checked:border-brand has-checked:bg-peach"><input type="radio" name="answer" value={n} required className="size-5 shrink-0 accent-brand-dark" />{o}</label>)}</div></fieldset></ActionForm>}
      </section>
    </article>
  );
}
