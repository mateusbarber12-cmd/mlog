import { Bell, BookOpenCheck, Camera, ChevronRight, FileSignature, GraduationCap, IdCard, KeyRound, LogOut, MessageCircle, Star, TriangleAlert, UserX, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/app/(auth)/actions";
import type { loadStart } from "@/app/conta/start";
import { Avatar } from "@/components/avatar";
import { levelOf } from "@/lib/levels";
import { workText } from "@/lib/work";
import { Stars } from "@/components/stars";
import { createClient } from "@/lib/supabase/server";

const row = "flex min-h-13 w-full items-center gap-3.5 text-left";
function Row({ icon: Icon, label, tag, end = true }: { icon: LucideIcon; label: string; tag?: string; end?: boolean }) {
  return <><Icon aria-hidden className="size-5 shrink-0 text-brand-dark" strokeWidth={1.7} /><span className="min-w-0 flex-1">{label}</span>{tag && <span className="rounded-full bg-peach px-2.5 py-1 text-xs font-medium text-brand-dark">{tag}</span>}{end && <ChevronRight aria-hidden className="size-4.5 shrink-0 text-muted" />}</>;
}
/** Perfil do profissional em forma de lista. No cadastro em análise, aparece resumido abaixo dos dados. */
export async function ProfileMenu({ start, compact }: { start: Awaited<ReturnType<typeof loadStart>>; compact?: boolean }) {
  const { data: score, error } = await (await createClient()).rpc("professional_score", { p_id: start.id });
  if (error) throw error;
  const left = start.lessons.filter((l) => !start.done.has(l.id)).length;
  type Item = [string, LucideIcon, string, string?];
  const groups: [string, Item[]][] = [
    ["Trabalho", [...(compact ? [] : [["/conta/cadastro", IdCard, "Dados, documentos e veículos"], ["/conta/avaliacoes", Star, "Pontos e avaliações"], ["/conta/ocorrencias", TriangleAlert, "Ocorrências"]] as Item[]), ["/conta/integracao", GraduationCap, "Integração", left ? `Faltam ${left}` : undefined], ["/conta/contrato", FileSignature, "Contrato", start.unsigned ? "Pendente" : undefined]]],
    ["Conta", [["/conta/foto", Camera, "Foto de perfil", start.photo ? undefined : "Adicionar"], ["/conta/avisos", Bell, "Avisos e notificações"], ["/recuperar-senha", KeyRound, "Trocar senha"]]],
    ["Ajuda e privacidade", [["/conta/ajuda", MessageCircle, "Central de ajuda"], ["/conta/privacidade", BookOpenCheck, "Aviso de privacidade"], ["/conta/excluir", UserX, "Excluir minha conta"]]],
  ];
  return (
    <>
      {!compact && <><h1 className="sr-only">Perfil</h1>
        <div className="card flex items-center gap-4 p-4"><Link href="/conta/foto" aria-label={start.photo ? "Trocar foto de perfil" : "Adicionar foto de perfil"} className="relative shrink-0"><Avatar id={start.id} version={start.photo} className="size-18" /><span className="absolute -bottom-1 -right-1 grid size-8 place-items-center rounded-full border-2 border-white bg-brand"><Camera aria-hidden className="size-4" /></span></Link>
        <Link href="/conta/cadastro" className="flex min-w-0 flex-1 items-center gap-3"><span className="min-w-0 flex-1"><span className="block text-lg font-semibold">{start.name}</span><span className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted">{score.rating ? <><Stars value={Math.round(score.rating)} />{Number(score.rating).toLocaleString("pt-BR")}</> : score.done ? "Sem avaliação ainda" : "Novo na Mlog"}</span><span className="block text-sm text-muted">{levelOf(score.points).name}, {score.points} pontos</span><span className="block text-sm text-muted">{workText(score)}</span></span><ChevronRight aria-hidden className="size-5 shrink-0" /></Link></div></>}
      <nav aria-label="Perfil">
        {groups.map(([name, links]) => <section key={name} aria-label={name}><h2 className="mb-1.5 mt-5 px-1 text-sm! font-medium! text-muted">{name}</h2><ul className="card divide-y divide-[#edf0f3] px-4">{links.map(([href, icon, label, tag]) => <li key={href}><Link href={href} transitionTypes={["nav-forward"]} className={row}><Row icon={icon} label={label} tag={tag} /></Link></li>)}</ul></section>)}
        <form action={signOut} className="card mt-5 px-4"><button className={`${row} text-red-800`}><Row icon={LogOut} label="Sair da conta" end={false} /></button></form>
      </nav>
    </>
  );
}
