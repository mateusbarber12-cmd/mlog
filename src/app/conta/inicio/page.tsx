import { ShieldCheck, Camera, ChevronRight, CircleHelp, CirclePlay, FileSignature, FileText, GraduationCap, IdCard, MapPin, TriangleAlert, Truck, Wallet, type LucideIcon } from "lucide-react";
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
  const receive = (balance.professional_payable ?? 0) + (balance.professional_held ?? 0), lessonsLeft = start.lessons.length - finished, todo = steps.filter((x) => !x.done && x.title !== "Integração"), days = score.data.days as number, trips = score.data.trips as number;
  const running = mine.some((s) => ["awaiting_pickup", "in_progress", "delivered"].includes(s.status));
  const [title, text] = invites.length ? ["Você foi escolhido!", "Leia o contrato do serviço e responda à empresa."]
    : mine.length ? [mine.length === 1 ? "Você tem um serviço" : `Você tem ${mine.length} serviços`, `Próximo: ${route(mine[0])}, ${when(mine[0])}.`]
    : list.length ? [list.length === 1 ? "Há uma oferta para você" : `Há ${list.length} ofertas para você`, "Veja o valor e o local e toque em Tenho interesse."]
    : waiting.some((x) => x.startsWith("Análise de risco")) ? ["Análise de risco pendente", "As ofertas voltam quando a consulta estiver em dia. Dúvidas? Fale com a Mlog."]
    : ["Aguardando serviço", "Você recebe um aviso quando surgir algo nas suas cidades."];
  return (
    <>
      <Hero title={title} stats={[["/conta/avaliacoes", `${days} ${days === 1 ? "diária" : "diárias"}`, trips ? `e ${trips} ${trips === 1 ? "viagem" : "viagens"}` : "Feitas"], ["/conta/avaliacoes", `${score.data.points} pontos`, levelOf(score.data.points).name], ["/conta/extrato", money(receive), "A receber"]]}>{text}</Hero>
      <Sheet>
        <PushAlerts compact />
        {invites.map((s) => <Link key={s.id} href={`/conta/servicos/${s.id}`} transitionTypes={["nav-forward"]} className="mb-4 block rounded-3xl bg-brand p-5"><span className="block text-lg font-semibold">Você foi escolhido</span><span className="mt-1 block">{s.modality}: {route(s)}, {when(s)}</span><span className="mt-4 flex min-h-12 items-center justify-center rounded-full bg-white px-5 font-semibold">Responder convite</span></Link>)}
        <nav aria-label="Atalhos" className="card mb-4 px-2 py-4"><ul className="grid grid-cols-4 gap-1">
          <Shortcut href="/conta/cadastro" icon={IdCard}>Meus dados</Shortcut><Shortcut href="/conta/cadastro#cidades" icon={MapPin}>Cidades</Shortcut>
          {start.kinds.includes("driver") || start.kinds.includes("carrier") ? <Shortcut href="/conta/cadastro#veiculos" icon={Truck}>{cars.count ? "Veículo" : "Agregar"}</Shortcut> : <Shortcut href="/conta/contrato" icon={FileSignature}>Contrato</Shortcut>}
          <Shortcut href={running ? "/conta/ocorrencias/nova" : "/conta/ocorrencias"} icon={TriangleAlert}>Ocorrência</Shortcut>
        </ul></nav>
        {todo.length > 0 && <section aria-label="Pendências" className="card mb-6 px-4"><ul className="divide-y divide-[#edf0f3]">{todo.map(({ title: t, short, href, icon: Icon }) => <li key={t}><Link href={href} transitionTypes={["nav-forward"]} className="flex min-h-14 items-center gap-3"><Icon aria-hidden className="size-5 shrink-0 text-brand-dark" strokeWidth={1.8} /><span className="min-w-0 flex-1 font-medium">{t}</span><span className="rounded-full bg-peach px-2.5 py-1 text-xs font-medium text-brand-dark">{short}</span><ChevronRight aria-hidden className="size-4.5 shrink-0" /></Link></li>)}</ul></section>}
        {mine.length > 0 && <><Heading href="/conta/servicos" link={mine.length > 1 ? `Ver todos (${mine.length})` : "Ver todos"}>Próximo serviço</Heading><div className="mb-6"><JobCard service={mine[0]} href={`/conta/servicos/${mine[0].id}`} status action={mine[0].status === "in_progress" ? "Enviar comprovante" : "Abrir serviço"} /></div></>}
        {list.length > 0 && <><Heading href="/conta/ofertas" link={`Ver todas (${list.length})`}>Para você</Heading><ul className="mb-6 grid gap-3 md:grid-cols-2">{list.slice(0, 3).map((s) => <li key={s.id}><JobCard service={s} href={`/conta/ofertas/${s.id}`} /></li>)}</ul></>}
        {lessonsLeft ? <Banner href="/conta/integracao" title={finished ? "Termine sua integração" : "Comece pela integração"} button={finished ? "Continuar" : "Começar"}>{lessonsLeft === 1 ? "Falta 1 aula curta." : `São ${lessonsLeft} aulas curtas.`} As empresas veem quem concluiu.</Banner>
          : start.kinds.includes("driver") && !cars.count ? <Banner href="/conta/cadastro#veiculos" title="Tem carro, bongo ou caminhão?" button="Agregar veículo">Cadastre e receba cargas também.</Banner>
          : <Banner href="/conta/treinalog" title="TreinaLog" button="Ver cursos">Aulas curtas, com prova e certificado.</Banner>}
        {!mine.length && !list.length && <Links items={[["/conta/cadastro#cidades", MapPin, "Atender mais cidades", "Mais cidades, mais ofertas."], ["/conta/treinalog", CirclePlay, "TreinaLog", "Aulas curtas com certificado."]]} />}
      </Sheet>
    </>
  );
}

/** Parte azul do início, colada na barra do topo, com o resumo em três números. */
const Hero = ({ title, stats, children }: { title: string; stats?: [string, string, string][]; children: React.ReactNode }) => (
  <section className="-mx-4 -mt-5 bg-linear-to-b from-[#0c2a46] to-[#174a78] px-4 pb-11 pt-2 text-white md:-mt-8 md:rounded-b-[1.75rem] md:pt-6">
    <h2>{title}</h2><p className="mt-1 text-sm text-[#dbe4ec]">{children}</p>
    {stats && <ul aria-label="Seu resumo" className="mt-4 grid grid-cols-3 divide-x divide-white/15 rounded-2xl bg-white/10 py-1">{stats.map(([href, value, text]) => <li key={text} className="min-w-0"><Link href={href} transitionTypes={["nav-forward"]} className="flex min-h-14 flex-col items-center justify-center px-1 text-center active:opacity-70"><span className="block max-w-full truncate text-[0.9rem] font-semibold tabular-nums">{value}</span><span className="block max-w-full truncate text-xs text-[#dbe4ec]">{text}</span></Link></li>)}</ul>}
  </section>
);
const Sheet = ({ children }: { children: React.ReactNode }) => <div className="relative -mx-4 -mt-6 rounded-t-[1.75rem] bg-sheet px-4 pt-6 md:mt-0 md:rounded-none">{children}</div>;
const Shortcut = ({ href, icon: Icon, children }: { href: string; icon: LucideIcon; children: string }) => <li><Link href={href} transitionTypes={["nav-forward"]} className="flex flex-col items-center gap-1.5 text-center text-xs transition-transform active:scale-95 motion-reduce:transform-none"><span className="grid size-12 place-items-center rounded-2xl bg-peach text-brand-dark"><Icon aria-hidden className="size-6" strokeWidth={1.7} /></span>{children}</Link></li>;
/** Chamada com foto, uma por vez, conforme o que ainda falta para a pessoa. */
const Banner = ({ href, title, button, children }: { href: string; title: string; button: string; children: React.ReactNode }) => (
  <Link href={href} transitionTypes={["nav-forward"]} className="relative isolate mb-6 block overflow-hidden rounded-3xl bg-[#0c2a46] p-5 text-white transition-transform active:scale-[.98] motion-reduce:transform-none">
    <Image src={driver} alt="" sizes="12rem" className="absolute inset-y-0 right-0 -z-10 h-full w-[46%] object-cover object-[50%_10%]" /><span aria-hidden className="absolute inset-0 -z-10 bg-linear-to-r from-[#0c2a46] from-54% to-transparent to-82%" />
    <span className="block max-w-[60%] text-[1.05rem] font-semibold leading-tight">{title}</span><span className="mt-1.5 block max-w-[58%] text-sm text-[#dbe4ec]">{children}</span><span className="mt-4 inline-flex min-h-10 items-center gap-1 rounded-full bg-brand px-4 text-sm font-semibold text-ink">{button}<ChevronRight aria-hidden className="size-4" /></span>
  </Link>
);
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
