import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { CourseVideo } from "@/components/course-video";
import { ProgressBar } from "@/components/start-steps";
import { course } from "@/lib/courses";
import { answerCourseLesson } from "../../../actions";
import { loadLessons } from "../../../load";

type Props = { params: Promise<{ id: string; n: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { const { id, n } = await params; return { title: course(id)?.lessons.find((l) => l.id === n)?.title }; }

export default async function Page({ params }: Props) {
  const { id, n } = await params, c = course(id), i = c?.lessons.findIndex((l) => l.id === n) ?? -1, l = c?.lessons[i];
  if (!c?.exam || !l) notFound();
  const ok = (await loadLessons()).has(`${id}-${n}`), next = c.lessons[i + 1];
  return (
    <article>
      <Link href={`/conta/treinalog/${id}`} className="inline-flex min-h-11 items-center underline underline-offset-4">{c.title}</Link>
      <p className="mb-2 mt-2 text-muted">Aula {i + 1} de {c.lessons.length}</p><ProgressBar value={i + 1} max={c.lessons.length} label="Aula atual" />
      <h1 className="mb-5 mt-5">{l.title}</h1>
      <div className="grid items-start gap-5 md:grid-cols-[19rem_1fr]">
        <CourseVideo key={l.id} file={`${id}-${n}`} title={l.title} className="mx-auto max-w-[20rem]" />
        <div className="min-w-0">
          <section className="bg-white p-5 sm:p-7">
            {ok ? <><h2 className="flex items-center gap-3"><Check aria-hidden className="size-7 text-[#0b6455]" />Aula concluída</h2><Link href={next ? `/conta/treinalog/${id}/aula/${next.id}` : `/conta/treinalog/${id}#prova`} className="btn-main mt-5 max-sm:w-full">{next ? "Próxima aula" : "Ir para a prova final"}</Link></>
              : <ActionForm key={l.id} action={answerCourseLesson} button="Responder" tone="btn-main" className="grid"><input type="hidden" name="course" value={id} /><input type="hidden" name="lesson" value={n} />
                <fieldset><legend className="text-lg font-semibold">{l.q}</legend><div className="mt-4 grid gap-3">{l.options!.map((o, k) => <label key={o} className="flex min-h-13 cursor-pointer items-center gap-3 rounded-2xl border border-[#cfd3d6] px-4 py-2 has-checked:border-brand has-checked:bg-peach"><input type="radio" name="answer" value={k} required className="size-5 shrink-0 accent-brand-dark" />{o}</label>)}</div></fieldset></ActionForm>}
          </section>
          <section className="mt-4 bg-white p-5 sm:p-7"><h2>Resumo da aula</h2>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">{l.scenes.filter((s) => s.kind !== "cover" && s.kind !== "end").map((s) => <div key={s.title}><h3 className="font-semibold">{s.title}</h3><ul className="mt-1.5 grid gap-1.5">{(s.items ?? s.lines).map((x) => <li key={x} className="flex gap-2"><Check aria-hidden className="mt-1 size-4 shrink-0 text-[#0b6455]" /><span>{x}</span></li>)}</ul></div>)}</div>
            <details className="mt-5"><summary className="flex min-h-11 cursor-pointer items-center underline underline-offset-4">Ler o texto do vídeo</summary><div className="grid gap-3">{l.scenes.map((s) => <p key={s.title}>{s.lines.join(" ")}</p>)}</div></details></section>
        </div>
      </div>
    </article>
  );
}
