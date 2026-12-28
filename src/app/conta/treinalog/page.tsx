import { Award, Check, Download, Play } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { CourseVideo } from "@/components/course-video";
import { Deck } from "@/components/deck";
import { course, courses, courseTitle } from "@/lib/courses";
import { date } from "@/lib/format";
import { loadCourses } from "./load";

export const metadata = { title: "TreinaLog" };

export default async function Page() {
  const done = await loadCourses(), library = courses.filter((c) => c.id !== "boas-vindas");
  return (
    <>
      <section className="grid items-center gap-6 overflow-hidden rounded-[1.75rem] bg-[radial-gradient(circle_at_85%_0,#1d4c78,#0c2a46_60%)] p-6 text-white sm:p-9 md:grid-cols-[1fr_15rem]">
        <div><h1 className="text-[2.1rem]!">Treina<span className="text-brand">Log</span></h1><p className="mt-3 max-w-md text-lg text-[#dbe4ec]">Vídeos de um minuto para trabalhar melhor. Assista, responda e pegue o seu certificado.</p>
          <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 font-medium"><Award aria-hidden className="size-5 text-brand" />{done.length === 1 ? "1 certificado" : `${done.length} certificados`}</p></div>
        <CourseVideo course={course("boas-vindas")!} className="mx-auto max-w-[15rem]" />
      </section>
      <h2 className="mb-4 mt-8">Biblioteca de cursos</h2>
      <Deck label="Biblioteca de cursos" unit="Curso" desktop="md:grid md:grid-cols-2 lg:grid-cols-4">
        {library.map((c) => { const ok = done.some((d) => d.course === c.id); return (
          <li key={c.id}><Link href={c.id === "integracao" ? "/conta/integracao" : `/conta/treinalog/${c.id}`} className="group relative block aspect-4/5 overflow-hidden rounded-[1.75rem] bg-[#0c2a46] text-white">
            <Image src={`/treinalog/${c.id}-capa.jpg`} alt="" fill sizes="(min-width: 64rem) 16rem, (min-width: 48rem) 45vw, 88vw" className="object-cover object-top transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none" />
            <span aria-hidden className="absolute inset-0 bg-linear-to-t from-[#0c2a46] from-25% via-[#0c2a46]/40 to-transparent" />
            <span className={`absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold ${ok ? "bg-[#d9efe6] text-[#0b6455]" : "bg-brand text-ink"}`}>{ok ? <><Check aria-hidden className="size-4" />Concluído</> : <><Play aria-hidden className="size-4" />1 minuto</>}</span>
            <span className="absolute inset-x-5 bottom-5"><span className="block text-xl font-semibold leading-tight">{c.title}</span><span className="mt-1.5 block text-[#dbe4ec]">{c.intro}</span></span>
          </Link></li>); })}
      </Deck>
      {done.length > 0 && <section className="mt-8 bg-white p-5 sm:p-7"><h2>Meus certificados</h2><ul className="mt-3 divide-y divide-line">{done.map((d) => <li key={d.course} className="flex flex-wrap items-center justify-between gap-3 py-3"><span><span className="block font-semibold">{courseTitle(d.course)}</span><span className="text-muted">{date(d.completed_at)}</span></span><a href={`/conta/treinalog/${d.course}/certificado`} aria-label={`Baixar certificado: ${courseTitle(d.course)}`} className="btn-line"><Download aria-hidden className="size-5" />Baixar</a></li>)}</ul></section>}
      <p className="mt-6 text-sm text-muted">Voz e animações feitas com inteligência artificial. Cursos livres da Mlog, gratuitos.</p>
    </>
  );
}
