import { Award, Check, Download, Play } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Deck } from "@/components/deck";
import { ProgressBar } from "@/components/start-steps";
import { courseMinutes, courses, courseTitle } from "@/lib/courses";
import { date } from "@/lib/format";
import { loadStart } from "../start";
import { loadCourses, loadLessons } from "./load";

export const metadata = { title: "TreinaLog" };

export default async function Page() {
  const [done, lessons, start] = await Promise.all([loadCourses(), loadLessons(), loadStart()]);
  const library = courses.map((c) => {
    const intro = c.id === "integracao", total = intro ? start.lessons.length : c.lessons.length;
    return { ...c, href: intro ? "/conta/integracao" : `/conta/treinalog/${c.id}`, total, seen: intro ? start.lessons.filter((l) => start.done.has(l.id)).length : c.lessons.filter((l) => lessons.has(`${c.id}-${l.id}`)).length, ok: done.some((d) => d.course === c.id) };
  });
  const next = library.find((c) => !c.ok);
  return (
    <>
      <section className="rounded-[1.75rem] bg-[radial-gradient(circle_at_85%_0,#1d4c78,#0c2a46_60%)] p-6 text-white sm:p-9 [&>p]:first-of-type:mt-0">
        <h1 className="text-[2.1rem]!">Treina<span className="text-brand">Log</span></h1><p className="mt-3 max-w-md text-lg text-[#dbe4ec]">Cursos gratuitos com aulas curtas, prova e certificado.</p>
        <div className="mt-5 flex flex-wrap items-center gap-4">{next && <Link href={next.href} className="btn-main max-sm:w-full"><Play aria-hidden className="size-5" />{next.seen ? "Continuar" : "Começar"}: {next.id === "integracao" ? "Integração" : next.title}</Link>}
          <p className="inline-flex items-center gap-2 font-medium"><Award aria-hidden className="size-6 text-brand" />{done.length === 1 ? "1 certificado" : `${done.length} certificados`}</p></div>
      </section>
      <h2 className="mb-4 mt-8">Biblioteca de cursos</h2>
      <Deck label="Biblioteca de cursos" unit="Curso" desktop="md:grid md:grid-cols-3">
        {library.map((c) => (
          <li key={c.id}><Link href={c.href} className="group relative block aspect-4/5 overflow-hidden rounded-[1.75rem] bg-[#0c2a46] text-white">
            <Image src={`/treinalog/${c.id}-capa.jpg`} alt="" fill sizes="(min-width: 48rem) 20rem, 88vw" className="object-cover object-top transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none" />
            <span aria-hidden className="absolute inset-0 bg-linear-to-t from-[#0c2a46] from-30% via-[#0c2a46]/40 to-transparent" />
            <span className={`absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold ${c.ok ? "bg-[#d9efe6] text-[#0b6455]" : "bg-brand text-ink"}`}>{c.ok ? <><Check aria-hidden className="size-4" />Concluído</> : <>{c.total} aulas, {courseMinutes(c)} min</>}</span>
            <span className="absolute inset-x-5 bottom-5"><span className="block text-xl font-semibold leading-tight">{c.title}</span><span className="mb-3 mt-1.5 block text-[#dbe4ec]">{c.intro}</span><ProgressBar value={c.ok ? c.total : c.seen} max={c.total} label={`Aulas concluídas: ${c.title}`} /><span className="mt-1.5 block text-sm">{c.ok ? c.total : c.seen} de {c.total} aulas</span></span>
          </Link></li>))}
      </Deck>
      {done.length > 0 && <section className="mt-8 bg-white p-5 sm:p-7"><h2>Meus certificados</h2><ul className="mt-3 divide-y divide-line">{done.map((d) => <li key={d.course} className="flex flex-wrap items-center justify-between gap-3 py-3"><span><span className="block font-semibold">{courseTitle(d.course)}</span><span className="text-muted">{date(d.completed_at)}</span></span><a href={`/conta/treinalog/${d.course}/certificado`} aria-label={`Baixar certificado: ${courseTitle(d.course)}`} className="btn-line"><Download aria-hidden className="size-5" />Baixar</a></li>)}</ul></section>}
      <p className="mt-6 text-sm text-muted">Voz e animações feitas com inteligência artificial. Cursos livres da Mlog.</p>
    </>
  );
}
