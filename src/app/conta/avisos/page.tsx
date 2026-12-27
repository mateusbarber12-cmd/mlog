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
      <ul className="mt-4 divide-y divide-line bg-white">{data.map((n) => <li key={n.id} className="p-5"><p className="font-semibold">{n.service_id ? <Link className="underline" href={`/conta/servicos/${n.service_id}`}>{n.title}</Link> : /^(Nova oferta|\d+ ofertas novas) para você$/.test(n.title) ? <Link className="underline" href="/conta/ofertas">{n.title}</Link> : n.title}{!n.read_at && <span className="ml-2 rounded bg-brand px-2 text-sm">Novo</span>}</p>{n.body && <p className="whitespace-pre-line break-words">{n.body}</p>}<p className="text-sm text-muted">{dateTime(n.created_at)}</p></li>)}</ul>
      <PushAlerts />
      <EmailAlerts>{account.professionalId ? "Você recebe os avisos dos seus serviços e das ofertas novas." : "Você recebe os avisos dos seus serviços e dos candidatos."}</EmailAlerts>
      {data.some((n) => !n.read_at) && <MarkRead />}
    </>
  );
}
