import { Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import { ProgressBar } from "@/components/start-steps";
import { WhatsappLink } from "@/components/whatsapp";
import { ActionForm } from "@/components/action-form";
import { CourseVideo } from "@/components/course-video";
import { loadStart } from "../start";
import { finishCourse } from "../treinalog/actions";
import { loadCourses } from "../treinalog/load";

export default async function Page() {
  const [{ lessons, done }, courses] = await Promise.all([loadStart(), loadCourses()]), finished = lessons.every((l) => done.has(l.id)), next = lessons.find((l) => !done.has(l.id)), certificate = courses.find((c) => c.course === "integracao");
  return (
    <>
      <Link href="/conta/treinalog" className="inline-flex min-h-11 items-center underline underline-offset-4">Biblioteca de cursos</Link>
      <h1>Boas-vindas e Integração</h1>
      <p className="mt-2 text-muted">Comece pelo vídeo de boas-vindas e siga as lições. As empresas veem quem concluiu.</p>
      <div className="mt-5 grid items-start gap-5 md:grid-cols-[16rem_1fr]"><CourseVideo file="integracao-boas-vindas" title="Boas-vindas" className="mx-auto max-w-[17rem]" />
      <div className="bg-white p-5"><p className="mb-3 font-semibold">{finished ? "Integração concluída. Bom trabalho!" : `${lessons.length - lessons.filter((l) => !done.has(l.id)).length} de ${lessons.length} lições`}</p><ProgressBar value={lessons.filter((l) => done.has(l.id)).length} max={lessons.length} label="Lições concluídas" />
        {next && <Link href={`/conta/integracao/${next.id}`} className="btn-main mt-5 max-sm:w-full">{done.size ? "Continuar" : "Começar"}</Link>}
        {finished && (certificate ? <a href={`/conta/treinalog/${certificate.course}/certificado`} className="btn-main mt-5 max-sm:w-full">Baixar certificado</a> : <ActionForm action={finishCourse} button="Pegar meu certificado" tone="btn-main" className="hidden"><input type="hidden" name="course" value="integracao" /></ActionForm>)}</div></div>
      <ol className="mt-4 divide-y divide-line bg-white px-5">{lessons.map((l, i) => <li key={l.id}><Link href={`/conta/integracao/${l.id}`} className="flex items-center gap-4 py-4"><span className={`grid size-10 shrink-0 place-items-center rounded-full font-semibold ${done.has(l.id) ? "bg-[#d9efe6] text-[#0b6455]" : "bg-peach text-brand-dark"}`}>{done.has(l.id) ? <Check aria-label="Concluída" className="size-5" /> : i + 1}</span><span className="min-w-0 flex-1"><span className="block font-semibold">{l.title}</span><span className="block text-muted">{l.intro}</span></span><ChevronRight aria-hidden className="size-5 shrink-0" /></Link></li>)}</ol>
      <p className="mt-8 flex flex-wrap items-center gap-4 text-muted">Ficou com dúvida?<WhatsappLink text="Olá! Estou fazendo a integração da Mlog e tenho uma dúvida.">Falar com a Mlog</WhatsappLink></p>
    </>
  );
}
