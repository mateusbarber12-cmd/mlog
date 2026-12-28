import { levelOf } from "@/lib/levels";
import { date } from "@/lib/format";
import Link from "next/link";
import { TestAccount } from "@/components/test-account";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { Card } from "@/components/fields";
import { drives, Documents, Facts, pendingItems, professionalFacts, ProfessionalForm, Regions, Vehicles, type Professional } from "@/components/registration";
import { requireStaff } from "@/lib/auth";
import { removePhoto } from "@/app/conta/foto/actions";
import { Avatar } from "@/components/avatar";
import { courseTitle } from "@/lib/courses";
import { lessonsFor } from "@/lib/onboarding";
import { createClient } from "@/lib/supabase/server";
import { RiskCard } from "../../risco/risk-card";
import { revealAccount } from "../../review-actions";
import { DocumentReview, LinkAccount, RegistrationReview, ServiceHistory, StatusTitle } from "../../review-blocks";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { roles } = await requireStaff();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await createClient();
  const [pro, services] = await Promise.all([db.from("professionals").select("*").eq("id", id).maybeSingle(), db.from("services").select("id, code, status, starts_at, origin").eq("professional_id", id).order("starts_at", { ascending: false }).limit(20)]);
  for (const x of [pro, services]) if (x.error) throw x.error;
  if (!pro.data) notFound();
  const p = pro.data as Professional, ops = roles.some((r) => r !== "finance"), pending = await pendingItems(id);
  const { data: total, error } = await db.rpc("professional_score", { p_id: id });
  if (error) throw error;
  const taken = await db.from("course_completions").select("course, completed_at").eq("professional_id", id).order("completed_at");
  if (taken.error) throw taken.error;
  const learned = await db.from("onboarding_lessons").select("lesson", { count: "exact", head: true }).eq("professional_id", id);
  if (learned.error) throw learned.error;
  const photo = await db.rpc("professional_photo_version", { p_id: id });
  if (photo.error) throw photo.error;
  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/admin/profissionais" className="inline-flex min-h-11 items-center underline">Profissionais</Link>
      <StatusTitle name={p.full_name} status={p.status} />
      {p.review_note && <p className="mt-2">Observação da análise: {p.review_note}</p>}
      {pending.length > 0 && <Card title="Pendências" intro="A aprovação é liberada quando tudo estiver resolvido."><ul className="list-disc space-y-1 pl-5">{pending.map((x) => <li key={x}>{x}</li>)}</ul></Card>}
      {ops && <RegistrationReview id={id} table="professional" status={p.status} blocked={pending.length > 0} />}
      {photo.data && <Card title="Foto de perfil"><div className="flex flex-wrap items-center gap-5"><Avatar id={id} version={photo.data} name={p.full_name} className="size-24" />{ops && <ActionForm action={removePhoto} button="Remover foto" tone="btn-line" className="hidden"><input type="hidden" name="id" value={id} /></ActionForm>}</div></Card>}
      {taken.data.length > 0 && <Card title="Cursos concluídos"><ul className="space-y-1">{taken.data.map((c) => <li key={c.course}>{courseTitle(c.course)}, em {date(c.completed_at)}</li>)}</ul></Card>}
      <Card title="Dados do profissional"><Facts items={professionalFacts(p)} />
        {ops && <details className="mt-4"><summary className="flex min-h-11 cursor-pointer items-center underline">Editar dados</summary><ProfessionalForm professional={p} button="Salvar dados" /></details>}</Card>
      {ops && <><Documents professional={p} Review={DocumentReview} /><RiskCard professionalId={id} /><Regions professionalId={id} />{drives(p.kinds) && <Vehicles professionalId={id} Review={DocumentReview} />}</>}
      {roles.includes("finance") && <Card title="Conta para recebimento" intro="Cada abertura fica registrada na auditoria."><ActionForm action={revealAccount} button="Ver dados da conta" className="hidden"><input type="hidden" name="id" value={id} /></ActionForm></Card>}
      {roles.some((r) => r !== "operations") && <Link href={`/admin/financeiro/profissional/${id}`} className="mt-4 inline-flex min-h-11 items-center underline">Ver saldo e extrato</Link>}
      {roles.includes("admin") && <TestAccount professional={id} />}
      {ops && !p.user_id && <Card title="Acesso à plataforma"><LinkAccount professionalId={id} /></Card>}
      <Card title="Desempenho"><Facts items={[["Nível", levelOf(total.points).name], ["Pontos", total.points], ["Diárias feitas", total.days], ["Viagens e cargas feitas", total.trips], ["Nota média", total.rating ? `${Number(total.rating).toLocaleString("pt-BR")} em ${total.reviews} avaliações` : "Sem avaliação"], ["Desistências após aceitar", total.left], ["Integração", `${learned.count} de ${lessonsFor(p.kinds).length} lições`]]} /></Card>
      <ServiceHistory rows={services.data!} />
    </div>
  );
}
