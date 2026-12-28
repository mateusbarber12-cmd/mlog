import { levelOf } from "@/lib/levels";
import { CalendarCheck, Camera, ChevronRight, FileSignature, FileText, GraduationCap, IdCard, MapPin, TriangleAlert, Truck, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CompanyHome } from "@/components/company-home";
import { Deck } from "@/components/deck";
import { PushAlerts } from "@/components/push-alerts";
import { pendingItems } from "@/components/registration";
import { Avatar } from "@/components/avatar";
import { StartSteps, type Step } from "@/components/start-steps";
import { Stars } from "@/components/stars";
import { OfferSummary, type ServiceCard, route, StatusBadge } from "@/components/service-parts";
import { loadBalances } from "@/components/statement";
import { dateTime, money } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { loadContact, requireMember } from "../access";
import { loadStart } from "../start";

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
  const start = await loadStart();
  if (start.mustRead) redirect("/conta/contrato");
  const finished = start.lessons.filter((l) => start.done.has(l.id)).length, first = start.name.split(" ")[0];
  const steps = [...(start.published ? [{ title: "Contrato da Mlog", text: start.unsigned ? "Leia e aceite para se candidatar às ofertas." : "Aceito", href: "/conta/contrato", done: !start.unsigned, icon: FileSignature }] : []),
    { title: "Integração", text: `${finished} de ${start.lessons.length} lições. As empresas veem quem concluiu.`, href: "/conta/integracao", done: finished === start.lessons.length, icon: GraduationCap },
    { title: "Foto de perfil", text: start.photo ? "Enviada" : "Ajuda a empresa a reconhecer você na chegada.", href: "/conta/foto", done: !!start.photo, icon: Camera }];
  if (start.status !== "approved") {
    const pending = await pendingItems(start.id), stopped = start.status === "suspended" || start.status === "rejected";
    return (
      <>
        <PushAlerts compact />
        <h1 className="text-3xl">Olá, {first}</h1>
        <section className="mt-5 rounded-3xl bg-[#0c2a46] p-6 text-white"><h2>Já posso me candidatar?</h2><p className="mt-2">{start.status === "suspended" ? "Seu cadastro está suspenso. Fale com a Mlog para regularizar." : start.status === "rejected" ? "Ainda não. Corrija os dados do cadastro e envie de novo." : pending.length ? "Ainda não. Complete os passos abaixo para a Mlog aprovar seu cadastro." : "Falta pouco. Está tudo enviado, e a Mlog dará a aprovação final."}</p></section>
        {stopped ? <p className="mt-5"><Link href="/conta/cadastro" className="btn-main">Ver meu cadastro</Link></p>
          : <StartSteps title="Seus primeiros passos" intro="As ofertas abrem quando o cadastro for aprovado." steps={[...registrationSteps(pending, start.kinds), ...steps]} />}
        <Help />
      </>
    );
  }
  const [offers, services, balance, cars, score] = await Promise.all([
    db.rpc("my_offers"), db.rpc("list_services", { p_group: "open" }), loadBalances("professional", professionalId!), db.from("vehicles").select("id", { count: "exact", head: true }).eq("owner_professional_id", professionalId!), db.rpc("professional_score", { p_id: professionalId! })]);
  for (const x of [offers, services, cars, score]) if (x.error) throw x.error;
  const open = (services.data as ServiceCard[]).sort((a, b) => a.starts_at.localeCompare(b.starts_at)), invites = open.filter((s) => s.status === "professional_selected"), mine = open.filter((s) => s.status !== "professional_selected");
  const list = (offers.data as ServiceCard[]).filter((o) => !o.application);
  const released = balance.professional_payable ?? 0, held = balance.professional_held ?? 0;
  return (
    <>
      <PushAlerts compact />
      <div className="flex items-center gap-4"><Avatar id={start.id} version={start.photo} className="size-14" /><h1 className="text-3xl">Olá, {first}</h1></div>
      <div className="mt-5"><Deck label="Seu resumo" unit="Cartão" desktop="md:grid md:grid-cols-3">
        <li><Link href="/conta/extrato" className="flex h-full min-h-48 flex-col rounded-3xl bg-[#0c2a46] p-6 text-white">
          <span className="flex items-center justify-between">A receber<ChevronRight aria-hidden className="size-5" /></span>
          <span className="mt-1 block text-4xl font-semibold tabular-nums">{money(released + held)}</span>
          <span className="mt-auto flex flex-wrap gap-x-6 gap-y-2 pt-4 text-sm"><span><span className="block text-[#c9d5e0]">Liberado para pagamento</span>{money(released)}</span><span><span className="block text-[#c9d5e0]">Aguardando prazo ou nota</span>{money(held)}</span></span>
        </Link></li>
        <li><dl className="grid h-full min-h-48 grid-cols-2 gap-4 rounded-3xl bg-brand p-6">{([["Diárias feitas", score.data.days, CalendarCheck], ["Viagens e cargas feitas", score.data.trips, Truck]] as const).map(([k, v, Icon]) => <div key={k} className="flex flex-col-reverse justify-end"><dt className="mt-1 font-medium">{k}</dt><dd className="text-5xl font-semibold tabular-nums"><Icon aria-hidden className="mb-3 size-7" strokeWidth={1.8} />{v}</dd></div>)}</dl></li>
        <li><Link href="/conta/avaliacoes" className="flex h-full min-h-48 flex-col rounded-3xl bg-white p-6">
          <span className="flex items-center justify-between">{levelOf(score.data.points).name}<ChevronRight aria-hidden className="size-5" /></span>
          <span className="mt-1 block text-4xl font-semibold tabular-nums">{score.data.points} pontos</span>
          <span className="mt-auto flex flex-wrap items-center gap-2 pt-4 text-muted">{score.data.rating ? <><Stars value={Math.round(score.data.rating)} />nota {Number(score.data.rating).toLocaleString("pt-BR")}</> : "Conclua serviços e receba boas notas para ganhar pontos."}</span>
        </Link></li>
      </Deck></div>
      <StartSteps title="Seus primeiros passos" intro="Conclua para ganhar a confiança das empresas." steps={steps} />
      {invites.map((s) => <Link key={s.id} href={`/conta/servicos/${s.id}`} className="mt-4 block rounded-3xl bg-brand p-6"><span className="block text-xl font-semibold">Você foi escolhido</span><span className="mt-1 block">{s.modality}: {route(s)}, {dateTime(s.starts_at)}</span><span className="mt-4 inline-flex min-h-11 items-center rounded-full bg-white px-5 font-medium">Responder convite</span></Link>)}
      <h2 className="mt-9 text-2xl">{mine.length > 1 ? "Seus serviços" : "Seu próximo serviço"}</h2>
      {mine.length === 0 && <p className="mt-3 bg-white p-6 text-muted">Nada marcado ainda. Candidate-se a uma oferta para começar.</p>}
      <ul className="mt-3 grid gap-3">
        {mine.slice(0, 3).map((s) => (
          <li key={s.id}><Link href={`/conta/servicos/${s.id}`} className="block bg-white p-5"><StatusBadge status={s.status} unit={s.unit} late={s.late} /><span className="mt-2 block text-lg font-semibold">{route(s)}</span><span className="block text-muted">{s.modality}, {dateTime(s.starts_at)}</span><span className="mt-2 flex items-center justify-between font-semibold tabular-nums">{money(s.value_cents)}<ChevronRight aria-hidden className="size-5 text-brand-dark" /></span></Link></li>
        ))}
      </ul>
      {mine.some((s) => ["awaiting_pickup", "in_progress", "delivered"].includes(s.status)) && <Link href="/conta/ocorrencias/nova" className="mt-3 flex items-center gap-4 rounded-3xl bg-[#0c2a46] p-5 text-white"><TriangleAlert aria-hidden className="size-9 shrink-0 text-brand" strokeWidth={1.7} /><span className="min-w-0 flex-1"><span className="block text-lg font-semibold">Problema na rota?</span><span className="block text-[#dbe4ec]">Registre a ocorrência com foto. A empresa é avisada.</span></span><ChevronRight aria-hidden className="size-5 shrink-0" /></Link>}
      <div className="mt-9 flex items-center justify-between gap-3"><h2 className="text-2xl">Para você</h2>{list.length > 0 && <Link href="/conta/ofertas" className="flex min-h-11 items-center font-medium text-brand-dark underline underline-offset-4">Ver todas ({list.length})</Link>}</div>
      {list.length === 0 && <p className="mt-3 bg-white p-6 text-muted">Nenhuma novidade nas suas cidades agora. <Link href="/conta/cadastro" className="underline">Atender mais cidades</Link></p>}
      {list.length > 0 && <div className="mt-3"><Deck label="Ofertas para você" unit="Oferta" desktop="md:grid md:grid-cols-2">{list.slice(0, 6).map((s) => <li key={s.id}><Link href={`/conta/ofertas#oferta-${s.code}`} className="block h-full bg-white p-5"><OfferSummary service={s} /></Link></li>)}</Deck></div>}
      {start.kinds.includes("driver") && !cars.count && <Link href="/conta/cadastro#veiculos" className="mt-9 flex items-center justify-between gap-3 rounded-3xl bg-white p-5"><span><span className="block text-lg font-semibold">Agregue seu veículo</span><span className="text-muted">Tem carro, bongo ou caminhão? Receba cargas como TAC.</span></span><ChevronRight aria-hidden className="size-5 shrink-0" /></Link>}
      <Help />
    </>
  );
}
const Help = () => <Link href="/conta/ajuda" className="mt-9 flex items-center justify-between gap-3 rounded-3xl bg-white p-5"><span><span className="block text-lg font-semibold">Ficou com dúvida?</span><span className="text-muted">Veja as respostas ou fale com a Mlog.</span></span><ChevronRight aria-hidden className="size-5 shrink-0" /></Link>;

/** Agrupa as pendências do cadastro em passos. O que está em análise já não depende da pessoa. */
function registrationSteps(pending: string[], kinds: string[]): Step[] {
  const step = (title: string, hash: string, icon: LucideIcon, match: RegExp, todo: string, ok: string): Step => {
    const items = pending.filter((x) => match.test(x)), left = items.filter((x) => !x.endsWith(": em análise"));
    return { title, icon, href: `/conta/cadastro#${hash}`, done: !left.length, text: left.length > 1 ? `Faltam ${left.length} itens.` : left.length ? todo : items.length ? "Enviado. A Mlog está conferindo." : ok };
  };
  const vehicle = /^(Veículo|CRLV do veículo)/, city = /cidade de atendimento/, account = /^Conta para recebimento/, data = /^(CNPJ ou MEI não|RNTRC não|CNH vencida)/;
  return [step("Seus dados", "dados", IdCard, data, "Falta uma informação.", "Preenchidos"),
    step("Documentos", "documentos", FileText, new RegExp(`^(?!${[vehicle, city, account, data].map((x) => x.source.replace("^", "")).join("|")}|Nenhuma)`), "Falta enviar um documento.", "Conferidos"),
    ...(kinds.includes("carrier") ? [step("Veículo", "veiculos", Truck, vehicle, "Envie o CRLV do veículo.", "Conferido")] : []),
    step("Cidades de atendimento", "cidades", MapPin, city, "Escolha onde quer trabalhar.", "Escolhidas"),
    step("Conta para recebimento", "conta", Wallet, account, "Informe sua chave Pix.", "Informada")];
}
