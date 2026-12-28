import { Award, Check, ChevronRight, Download, LockKeyhole, Play } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { ProgressBar } from "@/components/start-steps";
import { course, courseMinutes, courses, lessonTime } from "@/lib/courses";
import { finishCourse } from "../actions";
import { loadCourses, loadLessons } from "../load";

type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { return { title: course((await params).id)?.title }; }

export default async function Page({ params }: Props) {
  const { id } = await params, c = course(id);
  if (id === "integracao") redirect("/conta/integracao");
  if (!c?.exam) notFound();
  const [done, lessons] = await Promise.all([loadCourses(), loadLessons()]), mine = done.some((d) => d.course === id), seen = c.lessons.filter((l) => lessons.has(`${id}-${l.id}`)).length, ready = seen === c.lessons.length;
  const go = c.lessons.find((l) => !lessons.has(`${id}-${l.id}`)), other = courses.find((x) => x.exam && x.id !== id && !done.some((d) => d.course === x.id));
  return (
    <article>
      <Link href="/conta/treinalog" className="inline-flex min-h-11 items-center underline underline-offset-4">Biblioteca de cursos</Link>
      <header className="relative isolate mt-2 flex min-h-80 flex-col justify-end overflow-hidden rounded-[1.75rem] bg-[#0c2a46] p-6 text-white sm:p-9">
        <Image src={`/treinalog/${id}-capa.jpg`} alt="" fill priority sizes="(min-width: 64rem) 62rem, 100vw" className="-z-10 object-cover object-[50%_20%]" /><span aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-[#0c2a46] from-20% to-[#0c2a46]/20" />
        <h1>{c.title}</h1><p className="mt-2 text-lg text-[#dbe4ec]">{c.intro}</p><p className="mt-3 font-medium">{c.lessons.length} aulas, {courseMinutes(c)} minutos, prova final e certificado</p>
      </header>
      <div className="mt-4 grid items-start gap-4 md:grid-cols-[1fr_20rem]">
        <div className="min-w-0">
          <section className="bg-white p-5 sm:p-7"><h2>Aulas</h2><p className="mb-3 mt-1 text-muted">{seen} de {c.lessons.length} concluídas</p><ProgressBar value={seen} max={c.lessons.length} label="Aulas concluídas" />
            <ol className="mt-3 divide-y divide-line">{c.lessons.map((l, i) => { const ok = lessons.has(`${id}-${l.id}`); return (
              <li key={l.id}><Link href={`/conta/treinalog/${id}/aula/${l.id}`} className="flex min-h-18 items-center gap-4 py-3"><span className={`grid size-11 shrink-0 place-items-center rounded-full ${ok ? "bg-[#d9efe6] text-[#0b6455]" : l === go ? "bg-brand text-ink" : "bg-peach text-brand-dark"}`}>{ok ? <Check aria-label="Concluída" className="size-5" /> : <Play aria-hidden className="size-5" />}</span><span className="min-w-0 flex-1"><span className="block font-semibold">Aula {i + 1}: {l.title}</span><span className="block text-muted">Vídeo de {lessonTime(`${id}-${l.id}`)} e pergunta</span></span><ChevronRight aria-hidden className="size-5 shrink-0" /></Link></li>); })}</ol>
            {go && !mine && <Link href={`/conta/treinalog/${id}/aula/${go.id}`} className="btn-main mt-4 w-full">{seen ? "Continuar" : "Começar"} o curso</Link>}</section>
          <div id="prova" className="mt-4 scroll-mt-4">
          {mine ? (
            <section className="rounded-[1.25rem] bg-[#0c2a46] p-6 text-white"><Award aria-hidden className="size-12 text-brand" strokeWidth={1.5} /><h2 className="mt-3">Curso concluído. Parabéns!</h2><p className="mt-2 text-[#dbe4ec]">As empresas veem este curso quando você se candidata.</p>
              <div className="mt-5 flex flex-wrap gap-3"><a href={`/conta/treinalog/${id}/certificado`} className="btn-main max-sm:w-full"><Download aria-hidden className="size-5" />Baixar certificado</a>{other && <Link href={`/conta/treinalog/${other.id}`} className="btn-line text-ink max-sm:w-full">Próximo curso</Link>}</div></section>
          ) : ready ? (
            <section className="bg-white p-5 sm:p-7"><h2>Prova final</h2><p className="mt-1 text-muted">{c.exam.length} perguntas. Errou? É só tentar de novo.</p>
              <ActionForm action={finishCourse} button="Concluir curso" tone="btn-main" className="mt-6 grid gap-7"><input type="hidden" name="course" value={id} />
                {c.exam.map((q, i) => <fieldset key={q.q}><legend className="text-lg font-semibold">{i + 1}. {q.q}</legend><div className="mt-3 grid gap-3">{q.options.map((o, n) => <label key={o} className="flex min-h-13 cursor-pointer items-center gap-3 rounded-2xl border border-[#cfd3d6] px-4 py-2 has-checked:border-brand has-checked:bg-peach"><input type="radio" name={`q${i}`} value={n} required className="size-5 shrink-0 accent-brand-dark" />{o}</label>)}</div></fieldset>)}
              </ActionForm></section>
          ) : <section className="flex items-center gap-4 bg-white p-5 sm:p-7"><LockKeyhole aria-hidden className="size-8 shrink-0 text-muted" strokeWidth={1.7} /><div><h2>Prova final</h2><p className="mt-1 text-muted">Abre quando você concluir as {c.lessons.length} aulas.</p></div></section>}</div>
        </div>
        <aside className="bg-white p-5 sm:p-7">
          <h2>O que você vai aprender</h2><ul className="mt-3 grid gap-3">{c.goals!.map((x) => <li key={x} className="flex gap-3"><Check aria-hidden className="mt-0.5 size-5 shrink-0 text-[#0b6455]" />{x}</li>)}</ul>
          {c.note && <p className="mt-5 rounded-2xl bg-peach p-4">{c.note}</p>}
          <h3 className="mt-6 font-semibold">Fontes</h3><ul className="mt-1">{c.sources!.map(([t, href]) => <li key={href}><a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">{t}</a></li>)}</ul>
        </aside>
      </div>
    </article>
  );
}
