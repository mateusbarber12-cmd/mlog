import { Award, Check, Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { CourseVideo } from "@/components/course-video";
import { course, courses } from "@/lib/courses";
import { finishCourse } from "../actions";
import { loadCourses } from "../load";

type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { return { title: course((await params).id)?.title }; }

export default async function Page({ params }: Props) {
  const { id } = await params, c = course(id);
  if (id === "integracao") redirect("/conta/integracao");
  if (!c?.questions) notFound();
  const done = await loadCourses(), mine = done.find((d) => d.course === id), next = courses.find((x) => x.questions && x.id !== id && !done.some((d) => d.course === x.id));
  return (
    <article>
      <Link href="/conta/treinalog" className="inline-flex min-h-11 items-center underline underline-offset-4">Biblioteca de cursos</Link>
      <div className="mt-2 grid gap-6 md:grid-cols-[19rem_1fr]">
        <div><h1 className="mb-4 md:hidden">{c.title}</h1><CourseVideo course={c} className="mx-auto max-w-[22rem]" /></div>
        <div className="min-w-0"><h1 className="mb-4 hidden md:block">{c.title}</h1>
          {mine ? (
            <section className="rounded-[1.25rem] bg-[#0c2a46] p-6 text-white"><Award aria-hidden className="size-12 text-brand" strokeWidth={1.5} /><h2 className="mt-3">Curso concluído. Parabéns!</h2><p className="mt-2 text-[#dbe4ec]">As empresas veem este curso quando você se candidata.</p>
              <div className="mt-5 flex flex-wrap gap-3"><a href={`/conta/treinalog/${id}/certificado`} className="btn-main max-sm:w-full"><Download aria-hidden className="size-5" />Baixar certificado</a>{next && <Link href={`/conta/treinalog/${next.id}`} className="btn-line text-ink max-sm:w-full">Próximo curso</Link>}</div></section>
          ) : (
            <section className="bg-white p-5 sm:p-7"><h2>Valendo o certificado</h2><p className="mt-1 text-muted">Três perguntas. Errou? É só tentar de novo.</p>
              <ActionForm action={finishCourse} button="Concluir curso" tone="btn-main" className="mt-6 grid gap-7"><input type="hidden" name="course" value={id} />
                {c.questions.map((q, i) => <fieldset key={q.q}><legend className="text-lg font-semibold">{i + 1}. {q.q}</legend><div className="mt-3 grid gap-3">{q.options.map((o, n) => <label key={o} className="flex min-h-13 cursor-pointer items-center gap-3 rounded-2xl border border-[#cfd3d6] px-4 py-2 has-checked:border-brand has-checked:bg-peach"><input type="radio" name={`q${i}`} value={n} required className="size-5 shrink-0 accent-brand-dark" />{o}</label>)}</div></fieldset>)}
              </ActionForm></section>)}
          <section className="mt-4 bg-white p-5 sm:p-7"><h2>Resumo para consultar</h2>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">{c.scenes.filter((s) => s.kind !== "cover" && s.kind !== "end").map((s) => <div key={s.title}><h3 className="font-semibold">{s.title}</h3><ul className="mt-1.5 grid gap-1.5">{(s.items ?? s.lines).map((x) => <li key={x} className="flex gap-2"><Check aria-hidden className="mt-1 size-4 shrink-0 text-[#0b6455]" /><span>{x}</span></li>)}</ul></div>)}</div>
            <details className="mt-5"><summary className="flex min-h-11 cursor-pointer items-center underline underline-offset-4">Ler o texto do vídeo</summary><div className="grid gap-3">{c.scenes.map((s) => <p key={s.title}>{s.lines.join(" ")}</p>)}</div></details>
            {c.note && <p className="mt-4 rounded-2xl bg-peach p-4">{c.note}</p>}
            {c.sources && <><h3 className="mt-5 font-semibold">Fontes</h3><ul className="mt-1">{c.sources.map(([t, href]) => <li key={href}><a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">{t}</a></li>)}</ul></>}
          </section></div>
      </div>
    </article>
  );
}
