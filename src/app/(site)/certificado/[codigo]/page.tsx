import { Award, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { certificateCode, courseTitle } from "@/lib/courses";
import { date } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Conferir certificado", robots: { index: false } };

/** Conferência pública de certificado do TreinaLog. */
export default async function Page({ params }: { params: Promise<{ codigo: string }> }) {
  const code = (await params).codigo.replace(/[^0-9a-z]/gi, "").toUpperCase().slice(0, 20);
  const { data, error } = await (await createClient()).rpc("check_certificate", { p_code: code });
  if (error) throw error;
  const c = data as { name: string; course: string; completed_at: string; test: boolean } | null;
  return (
    <section className="panel panel-top bg-peach"><div className="mx-auto max-w-2xl px-4 pb-20 text-center">
      {c ? <><Award aria-hidden className="mx-auto size-20 text-brand-dark" strokeWidth={1.4} /><h1 className="mt-4">{c.test ? "Certificado de teste" : "Certificado válido"}</h1>
        <dl className="mt-8 grid gap-5 rounded-[2rem] bg-white p-7 text-left">{[["Nome", c.name], ["Curso", courseTitle(c.course)], ["Concluído em", date(c.completed_at)], ["Código", certificateCode(code)]].map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="text-xl font-semibold">{v}</dd></div>)}</dl>
        <p className="mt-5 text-muted">{c.test ? "Emitido em uma conta de teste da Mlog. Não vale como comprovante." : "Curso livre do TreinaLog, oferecido pela Mlog. Não é reconhecido pelo MEC nem substitui curso obrigatório."}</p></>
        : <><SearchX aria-hidden className="mx-auto size-20 text-brand-dark" strokeWidth={1.4} /><h1 className="mt-4">Certificado não encontrado</h1><p className="mt-4 text-lg text-muted">Confira se o código foi digitado igual ao do certificado.</p><Link href="/contato" className="btn-main mt-7">Falar com a Mlog</Link></>}
    </div></section>
  );
}
