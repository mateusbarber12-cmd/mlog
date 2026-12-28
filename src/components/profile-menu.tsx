import { Bell, BookOpenCheck, Camera, ChevronRight, CirclePlay, FileSignature, GraduationCap, IdCard, KeyRound, LogOut, MessageCircle, Star, TriangleAlert, UserX, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/app/(auth)/actions";
import type { loadStart } from "@/app/conta/start";
import { Avatar } from "@/components/avatar";
import { levelOf } from "@/lib/levels";
import { workText } from "@/lib/work";
import { Stars } from "@/components/stars";
import { createClient } from "@/lib/supabase/server";

const row = "flex min-h-15 w-full items-center gap-4 py-2 text-left";
function Row({ icon: Icon, label, tag, end = true }: { icon: LucideIcon; label: string; tag?: string; end?: boolean }) {
  return <><Icon aria-hidden className="size-6 shrink-0 text-muted" strokeWidth={1.7} /><span className="min-w-0 flex-1">{label}</span>{tag && <span className="rounded-full bg-peach px-3 py-1 text-sm font-semibold text-brand-dark">{tag}</span>}{end && <ChevronRight aria-hidden className="size-5 shrink-0" />}</>;
}
/** Perfil do profissional em forma de lista. No cadastro em análise, aparece resumido abaixo dos dados. */
export async function ProfileMenu({ start, compact }: { start: Awaited<ReturnType<typeof loadStart>>; compact?: boolean }) {
  const { data: score, error } = await (await createClient()).rpc("professional_score", { p_id: start.id });
  if (error) throw error;
  const left = start.lessons.filter((l) => !start.done.has(l.id)).length;
  const links: [string, LucideIcon, string, string?][] = [["/conta/integracao", GraduationCap, "Integração", left ? `Faltam ${left}` : undefined], ["/conta/treinalog", CirclePlay, "TreinaLog: cursos e certificados"],
    ...(compact ? [] : [["/conta/cadastro", IdCard, "Dados, documentos e veículos"], ["/conta/avaliacoes", Star, "Pontos e avaliações"], ["/conta/ocorrencias", TriangleAlert, "Ocorrências"]] as [string, LucideIcon, string][]),
    ["/conta/foto", Camera, "Foto de perfil", start.photo ? undefined : "Adicionar"], ["/conta/contrato", FileSignature, "Contrato", start.unsigned ? "Pendente" : undefined], ["/conta/privacidade", BookOpenCheck, "Aviso de privacidade"], ["/conta/avisos", Bell, "Avisos e notificações"], ["/conta/ajuda", MessageCircle, "Central de ajuda"], ["/recuperar-senha", KeyRound, "Trocar senha"]];
  return (
    <>
      {!compact && <><h1 className="sr-only">Perfil</h1>
        <div className="card flex items-center gap-4 p-4"><Link href="/conta/foto" aria-label={start.photo ? "Trocar foto de perfil" : "Adicionar foto de perfil"} className="relative shrink-0"><Avatar id={start.id} version={start.photo} className="size-18" /><span className="absolute -bottom-1 -right-1 grid size-8 place-items-center rounded-full border-2 border-white bg-brand"><Camera aria-hidden className="size-4" /></span></Link>
        <Link href="/conta/cadastro" className="flex min-w-0 flex-1 items-center gap-3"><span className="min-w-0 flex-1"><span className="block text-lg font-semibold">{start.name}</span><span className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted">{score.rating ? <><Stars value={Math.round(score.rating)} />{Number(score.rating).toLocaleString("pt-BR")}</> : score.done ? "Sem avaliação ainda" : "Novo na Mlog"}</span><span className="block text-sm text-muted">{levelOf(score.points).name}, {score.points} pontos</span><span className="block text-sm text-muted">{workText(score)}</span></span><ChevronRight aria-hidden className="size-5 shrink-0" /></Link></div></>}
      <nav aria-label="Perfil" className="mt-4 bg-white px-5 py-2"><ul className="divide-y divide-line">
        {links.map(([href, icon, label, tag]) => <li key={href}><Link href={href} className={row}><Row icon={icon} label={label} tag={tag} /></Link></li>)}
        <li><Link href="/conta/excluir" className={row}><Row icon={UserX} label="Excluir minha conta" /></Link></li>
        <li><form action={signOut}><button className={`${row} text-red-800`}><Row icon={LogOut} label="Sair da conta" end={false} /></button></form></li>
      </ul></nav>
    </>
  );
}
