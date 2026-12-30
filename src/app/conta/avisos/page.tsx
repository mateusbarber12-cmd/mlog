import { Bell, Briefcase, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { dateTime } from "@/lib/format";
import { EmailAlerts } from "@/components/email-alerts";
import { PushAlerts } from "@/components/push-alerts";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../access";
import { MarkRead } from "./mark-read";

export default async function Page() {
  const account = await requireMember();
  const { data, error } = await (await createClient()).from("notifications").select("*").order("created_at", { ascending: false }).order("id", { ascending: false }).limit(50);
  if (error) throw error;
  return (
    <>
      <h1 className="text-3xl">Avisos</h1>
      {data.length === 0 && <p className="mt-4 bg-white p-8 text-center text-muted">Nenhum aviso ainda.</p>}
      <ul className="mt-4 divide-y divide-line overflow-hidden bg-white">{data.map((n) => {
        const href = n.service_id ? `/conta/servicos/${n.service_id}` : /^(Nova oferta|\d+ ofertas novas) para você$/.test(n.title) ? "/conta/ofertas" : n.title.startsWith("Nota fiscal do depósito") ? "/conta/extrato/saldo#notas" : null;
        const body = <><span aria-hidden className={`grid size-10 shrink-0 place-items-center self-start rounded-full ${n.read_at ? "bg-[#edf1f5] text-muted" : "bg-peach text-brand-dark"}`}>{href === "/conta/ofertas" ? <Search className="size-5" strokeWidth={1.8} /> : n.service_id ? <Briefcase className="size-5" strokeWidth={1.8} /> : <Bell className="size-5" strokeWidth={1.8} />}</span><span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2 font-semibold">{n.title}{!n.read_at && <span className="rounded-full bg-brand px-2 text-xs">Novo</span>}</span>{n.body && <span className="block whitespace-pre-line break-words text-sm">{n.body}</span>}<span className="mt-0.5 block text-xs text-muted">{dateTime(n.created_at)}</span></span>{href && <ChevronRight aria-hidden className="size-5 shrink-0" />}</>;
        return <li key={n.id}>{href ? <Link href={href} className="flex items-center gap-3 p-4 active:bg-[#f3f6f9]">{body}</Link> : <div className="flex gap-3 p-4">{body}</div>}</li>;
      })}</ul>
      <PushAlerts />
      <EmailAlerts>{account.professionalId ? "Você recebe os avisos dos seus serviços e das ofertas novas." : "Você recebe os avisos dos seus serviços e dos candidatos."}</EmailAlerts>
      {data.some((n) => !n.read_at) && <MarkRead />}
    </>
  );
}
