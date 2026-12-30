import { ShieldCheck, CalendarCheck, Camera, ChevronRight, CircleAlert, CircleCheck, CircleHelp, CirclePlay, FileSignature, FileText, GraduationCap, IdCard, MapPin, MessageCircle, Star, TriangleAlert, Truck, Wallet, type LucideIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import driver from "@/assets/motorista-recorte.png";
import { CompanyHome } from "@/components/company-home";
import { JobCard, when } from "@/components/job-card";
import { PushAlerts } from "@/components/push-alerts";
import { pendingItems } from "@/components/registration";
import { StartSteps, type Step } from "@/components/start-steps";
import { route, type ServiceCard } from "@/components/service-parts";
import { loadBalances } from "@/components/statement";
import { money } from "@/lib/format";
import { levelOf } from "@/lib/levels";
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
  const finished = start.lessons.filter((l) => start.done.has(l.id)).length;
  const steps = [...(start.published ? [{ title: "Contrato da Mlog", text: start.unsigned ? "Leia e aceite para se candidatar às ofertas." : "Aceito", href: "/conta/contrato", done: !start.unsigned, icon: FileSignature, short: "Leia e aceite" }] : []),
    { title: "Integração", text: `${finished} de ${start.lessons.length} lições. As empresas veem quem concluiu.`, href: "/conta/integracao", done: finished === start.lessons.length, icon: GraduationCap, short: `${finished} de ${start.lessons.length} lições` },
    { title: "Foto de perfil", text: start.photo ? "Enviada" : "Ajuda a empresa a reconhecer você na chegada.", href: "/conta/foto", done: !!start.photo, icon: Camera, short: "Inclua uma foto sua" }];
  if (start.status !== "approved") {
    const pending = await pendingItems(start.id), stopped = start.status === "suspended" || start.status === "rejected";
    return (
      <>
        <Hero title={stopped ? "Cadastro parado" : pending.length ? "Falta pouco para começar" : "Tudo enviado"}>{start.status === "suspended" ? "Seu cadastro está suspenso. Fale com a Mlog para regularizar." : start.status === "rejected" ? "Corrija os dados do cadastro e envie de novo." : pending.length ? "Complete os passos abaixo para a Mlog aprovar seu cadastro." : "A Mlog dará a aprovação final. Você recebe um aviso."}</Hero>
        <Sheet>
          <PushAlerts compact />
          {stopped ? <p><Link href="/conta/cadastro" className="btn-main w-full">Ver meu cadastro</Link></p>
            : <StartSteps title="Seus primeiros passos" intro="As ofertas abrem quando o cadastro for aprovado." steps={[...registrationSteps(pending, start.kinds), ...steps]} />}
          <Links items={[["/conta/ajuda", CircleHelp, "Ficou com dúvida?", "Veja as respostas ou fale com a Mlog."]]} />
        </Sheet>
      </>
    );
  }
  const [offers, services, balance, cars, score, waiting] = await Promise.all([
    db.rpc("my_offers"), db.rpc("list_services", { p_group: "open" }), loadBalances("professional", professionalId!), db.from("vehicles").select("id", { count: "exact", head: true }).eq("owner_professional_id", professionalId!), db.rpc("professional_score", { p_id: professionalId! }), pendingItems(professionalId!)]);
  for (const x of [offers, services, cars, score]) if (x.error) throw x.error;
  const open = (services.data as ServiceCard[]).sort((a, b) => a.starts_at.localeCompare(b.starts_at)), invites = open.filter((s) => s.status === "professional_selected"), mine = open.filter((s) => s.status !== "professional_selected").sort((a, b) => Number(a.status === "delivered") - Number(b.status === "delivered")); // o que já foi entregue fica por último
  const list = (offers.data as ServiceCard[]).filter((o) => !o.application);
  const receive = (balance.professional_payable ?? 0) + (balance.professional_held ?? 0), todo = steps.filter((x) => !x.done), days = score.data.days as number, trips = score.data.trips as number;
  const running = mine.some((s) => ["awaiting_pickup", "in_progress", "delivered"].includes(s.status));
  const [title, text] = invites.length ? ["Você foi escolhido!", "Leia o contrato do serviço e responda à empresa."]
    : mine.length ? [mine.length === 1 ? "Você tem um serviço" : `Você tem ${mine.length} serviços`, `Próximo: ${route(mine[0])}, ${when(mine[0])}.`]
    : list.length ? [list.length === 1 ? "Há uma oferta para você" : `Há ${list.length} ofertas para você`, "Veja o valor e o local e toque em Tenho interesse."]
    : waiting.some((x) => x.startsWith("Análise de risco")) ? ["Análise de risco pendente", "As ofertas voltam quando a consulta estiver em dia. Dúvidas? Fale com a Mlog."]
    : ["Aguardando serviço", "Você recebe um aviso quando surgir algo nas suas cidades."];
  return (
    <>
      <Hero title={title} cards={<>
        {todo.map((x) => <Mini key={x.title} href={x.href} icon={x.icon} title={x.title} text={x.short} alert />)}
        <Mini href="/conta/cadastro#cidades" icon={MapPin} title="Cidades" text="Onde você atende" />
        <Mini href="/conta/extrato" icon={Wallet} title={money(receive)} text="A receber" />
        <Mini href="/conta/avaliacoes" icon={CalendarCheck} title={`${days} ${days === 1 ? "diária" : "diárias"}`} text={trips ? `Feitas, e ${trips} ${trips === 1 ? "viagem" : "viagens"}` : "Feitas na Mlog"} />
        <Mini href="/conta/avaliacoes" icon={Star} title={`${score.data.points} pontos`} text={levelOf(score.data.points).name} />
        <Mini href="/conta/cadastro" icon={IdCard} title="Meus dados" text="Documentos e veículo" />
      </>}>{text}</Hero>
      <Sheet>
        <PushAlerts compact />
        {invites.map((s) => <Link key={s.id} href={`/conta/servicos/${s.id}`} transitionTypes={["nav-forward"]} className="mb-4 block rounded-3xl bg-brand p-5"><span className="block text-lg font-semibold">Você foi escolhido</span><span className="mt-1 block">{s.modality}: {route(s)}, {when(s)}</span><span className="mt-4 flex min-h-12 items-center justify-center rounded-full bg-white px-5 font-semibold">Responder convite</span></Link>)}
        {mine.length > 0 && <><Heading href="/conta/servicos" link={mine.length > 1 ? `Ver todos (${mine.length})` : "Ver todos"}>Próximo serviço</Heading><div className="mb-6"><JobCard service={mine[0]} href={`/conta/servicos/${mine[0].id}`} status action={mine[0].status === "in_progress" ? mine[0].kind === "helper_daily" ? "Enviar comprovante" : "Enviar canhotos" : "Abrir serviço"} /></div></>}
        {running && <Link href="/conta/ocorrencias/nova" transitionTypes={["nav-forward"]} className="card -mt-3 mb-6 flex min-h-13 items-center gap-3 px-4"><TriangleAlert aria-hidden className="size-5 shrink-0 text-brand-dark" strokeWidth={1.8} /><span className="flex-1 font-medium">Problema na rota?</span><span className="text-sm text-brand-dark">Registrar</span><ChevronRight aria-hidden className="size-4.5 shrink-0" /></Link>}
        <section aria-labelledby="dicas" className="relative mb-7 overflow-hidden rounded-3xl bg-[#e3ebf3]">
          <div className="relative min-h-28 p-4 pr-36"><h2 id="dicas">Fique por dentro</h2><p className="mt-1 text-sm text-[#3d4852]">O que ajuda você a conseguir mais serviços.</p>
            <Image src={driver} alt="" sizes="9rem" className="absolute right-0 top-0 h-full w-32 object-cover object-[50%_8%] [mask-image:linear-gradient(to_right,transparent,black_35%)]" /></div>
          <ul className="card relative m-2 mt-0 divide-y divide-[#edf0f3] px-3">
            {start.kinds.includes("driver") && !cars.count && <Tip href="/conta/cadastro#veiculos" icon={Truck} title="Agregue seu veículo">Carro, bongo, van ou caminhão.</Tip>}
            <Tip href="/conta/treinalog" icon={CirclePlay} title="TreinaLog">Aulas curtas com certificado.</Tip>
            <Tip href="/conta/ajuda" icon={CircleCheck} title="Me candidatei. E agora?">Veja como a empresa escolhe.</Tip>
          </ul>
        </section>
        {list.length > 0 && <><Heading href="/conta/ofertas" link={`Ver todas (${list.length})`}>Ofertas</Heading><ul className="mb-7 grid grid-cols-1 gap-3 md:grid-cols-2">{list.slice(0, 4).map((s) => <li key={s.id}><JobCard service={s} href={`/conta/ofertas/${s.id}`} /></li>)}</ul></>}
        <Link href="/conta/ajuda" transitionTypes={["nav-forward"]} className="flex items-center gap-4 rounded-3xl bg-linear-to-r from-[#0c2a46] to-[#174a78] p-5 text-white"><MessageCircle aria-hidden className="size-9 shrink-0 text-brand" strokeWidth={1.6} /><span className="flex-1"><span className="block font-semibold">Ficou com dúvida?</span><span className="block text-sm text-[#dbe4ec]">Veja as respostas ou fale com a Mlog.</span></span><ChevronRight aria-hidden className="size-5 shrink-0" /></Link>
      </Sheet>
    </>
  );
}

/** Parte azul do início, colada na barra do topo, com cartões que deslizam. */
const Hero = ({ title, cards, children }: { title: string; cards?: React.ReactNode; children: React.ReactNode }) => (
  <section className="-mx-4 -mt-5 bg-linear-to-b from-[#0c2a46] to-[#174a78] px-4 pb-11 pt-2 text-white md:-mt-8 md:rounded-b-[1.75rem] md:pt-6">
    <h2 className="text-[1.25rem]!">{title}</h2><p className="mt-1 text-sm text-[#dbe4ec]">{children}</p>
    {cards && <ul aria-label="Seu resumo" data-swipe className="no-bar relative -mx-4 mt-4 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto overscroll-x-contain px-4">{cards}</ul>}
  </section>
);
const Sheet = ({ children }: { children: React.ReactNode }) => <div className="relative -mx-4 -mt-6 rounded-t-[1.75rem] bg-sheet px-4 pt-6 md:mt-0 md:rounded-none">{children}</div>;
const Mini = ({ href, icon: Icon, title, text, alert }: { href: string; icon: LucideIcon; title: string; text: string; alert?: boolean }) => (
  <li className="w-30 shrink-0 snap-start"><Link href={href} transitionTypes={["nav-forward"]} className="flex h-full min-h-28 flex-col rounded-2xl bg-white p-3 text-ink transition-transform active:scale-95 motion-reduce:transform-none">
    <span className="flex items-start justify-between"><span className="grid size-8 place-items-center rounded-xl bg-peach text-brand-dark"><Icon aria-hidden className="size-4.5" strokeWidth={1.8} /></span>{alert && <CircleAlert aria-label="Pendente" className="size-5 fill-[#c62828] text-white" />}</span>
    <span className="mt-auto block pt-2 text-[0.85rem] font-semibold leading-tight tabular-nums">{title}</span><span className="mt-0.5 block text-xs leading-snug text-muted">{text}</span></Link></li>
);
const Tip = ({ href, icon: Icon, title, children }: { href: string; icon: LucideIcon; title: string; children: string }) => <li><Link href={href} transitionTypes={["nav-forward"]} className="flex min-h-15 items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-peach text-brand-dark"><Icon aria-hidden className="size-4.5" strokeWidth={1.8} /></span><span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="block text-sm text-muted">{children}</span></span><ChevronRight aria-hidden className="size-4.5 shrink-0" /></Link></li>;
const Heading = ({ href, link, children }: { href?: string; link?: string; children: React.ReactNode }) => <div className="mb-2 flex min-h-11 items-center justify-between gap-3"><h2>{children}</h2>{href && <Link href={href} className="flex min-h-11 items-center font-medium text-brand-dark">{link}</Link>}</div>;
type LinkItem = [string, LucideIcon, string, string];
const Links = ({ items }: { items: LinkItem[] }) => <ul className="card mt-2 divide-y divide-[#edf0f3] px-4">{items.map(([href, Icon, title, text]) => <li key={title}><Link href={href} transitionTypes={["nav-forward"]} className="flex min-h-18 items-center gap-3.5 py-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-peach text-brand-dark"><Icon aria-hidden className="size-5" strokeWidth={1.8} /></span><span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="block text-sm text-muted">{text}</span></span><ChevronRight aria-hidden className="size-5 shrink-0" /></Link></li>)}</ul>;

/** Agrupa as pendências do cadastro em passos. O que está em análise já não depende da pessoa. */
function registrationSteps(pending: string[], kinds: string[]): Step[] {
  const step = (title: string, hash: string, icon: LucideIcon, match: RegExp, todo: string, ok: string): Step => {
    const items = pending.filter((x) => match.test(x)), left = items.filter((x) => !x.endsWith(": em análise"));
    return { title, icon, href: `/conta/cadastro#${hash}`, done: !left.length, text: left.length > 1 ? `Faltam ${left.length} itens.` : left.length ? todo : items.length ? "Enviado. A Mlog está conferindo." : ok };
  };
  const vehicle = /^(Veículo|CRLV do veículo)/, city = /cidade de atendimento/, account = /^Conta para recebimento/, risk = /^Análise de risco/, data = /^(CNPJ ou MEI não|RNTRC não|CNH vencida)/;
  return [step("Seus dados", "dados", IdCard, data, "Falta uma informação.", "Preenchidos"),
    step("Documentos", "documentos", FileText, new RegExp(`^(?!${[vehicle, city, account, data, risk].map((x) => x.source.replace("^", "")).join("|")}|Nenhuma)`), "Falta enviar um documento.", "Conferidos"),
    ...(kinds.includes("carrier") ? [step("Veículo", "veiculos", Truck, vehicle, "Envie o CRLV do veículo.", "Conferido")] : []),
    step("Cidades de atendimento", "cidades", MapPin, city, "Escolha onde quer trabalhar.", "Escolhidas"),
    step("Conta para recebimento", "conta", Wallet, account, "Informe sua chave Pix.", "Informada"),
    ...(pending.some((x) => risk.test(x)) ? [{ ...step("Análise de risco", "", ShieldCheck, risk, "Fale com a Mlog para resolver.", ""), href: "/conta/ajuda" }] : [])];
}
