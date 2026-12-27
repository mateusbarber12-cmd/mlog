import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CompanyHome } from "@/components/company-home";
import { PushAlerts } from "@/components/push-alerts";
import { Stars } from "@/components/stars";
import { OfferSummary, type ServiceCard, route, StatusBadge } from "@/components/service-parts";
import { loadBalances } from "@/components/statement";
import { dateTime, money } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { loadContact, requireMember } from "../access";

/** Tela inicial do aplicativo: o que tem a receber, o que fazer agora e as ofertas novas. */
export default async function Page() {
  const { companyId, professionalId, email } = await requireMember();
  const db = await createClient();
  if (companyId) {
    const [company, contact] = await Promise.all([db.from("companies").select("legal_name, trade_name, status").eq("id", companyId).single(), loadContact()]);
    if (company.error) throw company.error;
    if (company.data.status !== "approved") redirect("/conta");
    return <CompanyHome companyId={companyId} name={company.data.trade_name || company.data.legal_name} email={email} contact={contact} />;
  }
  const [me, offers, services, balance, contract, accepted, cars, score] = await Promise.all([
    db.from("professionals").select("full_name, status, kinds").eq("id", professionalId!).single(), db.rpc("my_offers"), db.rpc("list_services", { p_group: "open" }), loadBalances("professional", professionalId!),
    db.from("contract_versions").select("id").eq("audience", "professional").not("published_at", "is", null).order("number", { ascending: false }).limit(1).maybeSingle(), db.from("contract_acceptances").select("version_id").eq("professional_id", professionalId!), db.from("vehicles").select("id", { count: "exact", head: true }).eq("owner_professional_id", professionalId!), db.rpc("professional_score", { p_id: professionalId! })]);
  for (const x of [me, offers, services, contract, accepted, cars, score]) if (x.error) throw x.error;
  if (me.data!.status !== "approved") redirect("/conta");
  const unsigned = !!contract.data && !accepted.data!.some((a) => a.version_id === contract.data!.id);
  const open = (services.data as ServiceCard[]).sort((a, b) => a.starts_at.localeCompare(b.starts_at)), invites = open.filter((s) => s.status === "professional_selected"), mine = open.filter((s) => s.status !== "professional_selected");
  const list = (offers.data as ServiceCard[]).filter((o) => !o.application);
  const released = balance.professional_payable ?? 0, held = balance.professional_held ?? 0;
  return (
    <>
      <PushAlerts compact />
      <h1 className="text-3xl">Olá, {me.data!.full_name.split(" ")[0]}</h1>
      <Link href="/conta/extrato" className="mt-5 block rounded-3xl bg-[#0c2a46] p-6 text-white">
        <span className="flex items-center justify-between">A receber<ChevronRight aria-hidden className="size-5" /></span>
        <span className="mt-1 block text-4xl font-semibold tabular-nums">{money(released + held)}</span>
        <span className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm"><span><span className="block text-[#c9d5e0]">Liberado para pagamento</span>{money(released)}</span><span><span className="block text-[#c9d5e0]">Aguardando prazo ou nota</span>{money(held)}</span></span>
      </Link>
      <Link href="/conta/avaliacoes" className="mt-4 flex items-center justify-between gap-3 rounded-3xl bg-white p-5"><span><span className="block text-lg font-semibold">{score.data.points} pontos</span><span className="flex flex-wrap items-center gap-2 text-muted">{score.data.rating ? <><Stars value={Math.round(score.data.rating)} />nota {Number(score.data.rating).toLocaleString("pt-BR")}</> : "Conclua serviços e receba boas notas para ganhar pontos."}</span></span><ChevronRight aria-hidden className="size-5 shrink-0" /></Link>
      {unsigned && <Link href="/conta/contrato" className="mt-4 flex items-center justify-between gap-3 rounded-3xl border border-brand bg-peach p-5"><span><span className="block text-lg font-semibold">Aceitar o contrato da Mlog</span>Leia e aceite para se candidatar às ofertas.</span><ChevronRight aria-hidden className="size-5 shrink-0" /></Link>}
      {invites.map((s) => <Link key={s.id} href={`/conta/servicos/${s.id}`} className="mt-4 block rounded-3xl bg-brand p-6"><span className="block text-xl font-semibold">Você foi escolhido</span><span className="mt-1 block">{s.modality}: {route(s)}, {dateTime(s.starts_at)}</span><span className="mt-4 inline-flex min-h-11 items-center rounded-full bg-white px-5 font-medium">Responder convite</span></Link>)}
      <h2 className="mt-9 text-2xl">{mine.length > 1 ? "Seus serviços" : "Seu próximo serviço"}</h2>
      {mine.length === 0 && <p className="mt-3 bg-white p-6 text-muted">Nada marcado ainda. Candidate-se a uma oferta para começar.</p>}
      <ul className="mt-3 grid gap-3">
        {mine.slice(0, 3).map((s) => (
          <li key={s.id}><Link href={`/conta/servicos/${s.id}`} className="block bg-white p-5"><StatusBadge status={s.status} unit={s.unit} late={s.late} /><span className="mt-2 block text-lg font-semibold">{route(s)}</span><span className="block text-muted">{s.modality}, {dateTime(s.starts_at)}</span><span className="mt-2 flex items-center justify-between font-semibold tabular-nums">{money(s.value_cents)}<ChevronRight aria-hidden className="size-5 text-brand-dark" /></span></Link></li>
        ))}
      </ul>
      <div className="mt-9 flex items-center justify-between gap-3"><h2 className="text-2xl">Para você</h2>{list.length > 0 && <Link href="/conta/ofertas" className="flex min-h-11 items-center font-medium text-brand-dark underline underline-offset-4">Ver todas ({list.length})</Link>}</div>
      {list.length === 0 && <p className="mt-3 bg-white p-6 text-muted">Nenhuma novidade nas suas cidades agora. <Link href="/conta" className="underline">Atender mais cidades</Link></p>}
      <ul className="mt-3 grid gap-3 md:grid-cols-2">{list.slice(0, 4).map((s) => <li key={s.id}><Link href={`/conta/ofertas#oferta-${s.code}`} className="block bg-white p-5"><OfferSummary service={s} /></Link></li>)}</ul>
      {me.data!.kinds.includes("driver") && !cars.count && <Link href="/conta#veiculos" className="mt-9 flex items-center justify-between gap-3 rounded-3xl bg-white p-5"><span><span className="block text-lg font-semibold">Agregue seu veículo</span><span className="text-muted">Tem carro, bongo ou caminhão? Receba cargas como TAC.</span></span><ChevronRight aria-hidden className="size-5 shrink-0" /></Link>}
    </>
  );
}
