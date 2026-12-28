import { PushAlerts } from "./push-alerts";
import { AlertTriangle, CalendarDays, ChartColumn, CheckCircle2, ChevronRight, Clock, ClipboardList, FileSignature, Plus, Star, Truck, UserRound } from "lucide-react";
import Link from "next/link";
import { dateTime, money } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { ContactPrompt, type Contact } from "./contact-form";
import { route, StatusBadge, type ServiceCard } from "./service-parts";
import { loadBalances } from "./statement";

type Item = ServiceCard & { candidates?: number; professional?: string | null };
type Home = { open: number; running: number; late: number; done_month: number; occurrences: number; choose: Item[]; proposals: Item[]; confirm: Item[]; review: Item[]; next: Item[] };
const weekday = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Bahia", weekday: "long", day: "2-digit", month: "2-digit" }).replace("-feira", "");

/** Tela inicial da empresa: o que depende dela, o saldo e os próximos 14 dias. */
export async function CompanyHome({ companyId, name, email, contact }: { companyId: string; name: string; email: string; contact: Contact & { contact_confirmed_at: string | null } }) {
  const db = await createClient();
  const [home, b, contract, accepted] = await Promise.all([db.rpc("company_home"), loadBalances("company", companyId), db.from("contract_versions").select("id").eq("audience", "company").not("published_at", "is", null).order("number", { ascending: false }).limit(1).maybeSingle(), db.from("contract_acceptances").select("version_id").eq("company_id", companyId)]);
  for (const x of [home, contract, accepted]) if (x.error) throw x.error;
  const unsigned = !!contract.data && !accepted.data!.some((a) => a.version_id === contract.data!.id);
  const h = home.data as Home;
  const days = Map.groupBy(h.next, (s) => weekday(s.starts_at));
  return (
    <>
      {!contact.contact_confirmed_at && <ContactPrompt contact={contact} email={email} />}
      <PushAlerts compact />
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h1>Olá, {contact.full_name.split(" ")[0] || name}</h1><p className="mt-1 text-muted">{name}</p></div><Link href="/conta/servicos/novo" className="btn-main"><Plus aria-hidden className="size-5" />Contratar profissional</Link></div>
      <div className="mt-6 grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <section aria-label="Saldo" className="rounded-3xl bg-[#0c2a46] p-6 text-white sm:p-7">
          <h2 className="text-base! font-normal!">Disponível para contratar</h2>
          <p className="mt-1 text-4xl font-semibold tabular-nums">{money(b.company_credit ?? 0)}</p>
          <p className="mt-2 text-sm text-[#c9d5e0]">Reservado em serviços contratados: <span className="tabular-nums">{money(b.company_reserved ?? 0)}</span></p>
          <div className="mt-6 flex flex-wrap gap-3"><Link href="/conta/extrato/saldo?adicionar=1" className="btn-main">Adicionar saldo</Link><Link href="/conta/extrato" className="btn rounded-full border border-white/50 px-6 font-medium hover:bg-white/10">Minha Carteira</Link></div>
        </section>
        <dl className="grid grid-cols-2 gap-4">
          {([[ClipboardList, "Serviços abertos", h.open, "/conta/servicos", "bg-[#ffe6d3] text-[#a84300]"], [Truck, "Em andamento", h.running, "/conta/servicos?situacao=in_progress", "bg-[#dfeaf5] text-[#17466f]"], [Clock, "Em atraso", h.late, "/conta/servicos?atraso=1", h.late ? "bg-red-100 text-red-900" : "bg-[#fcedc2] text-[#735000]"], [CheckCircle2, "Concluídos no mês", h.done_month, "/conta/servicos?grupo=encerrados", "bg-[#d9f0ea] text-[#0b6455]"]] as const).map(([Icon, label, n, href, tone]) => (
            <div key={label} className="relative bg-white p-5"><span aria-hidden className={`grid size-10 place-items-center rounded-xl ${tone}`}><Icon className="size-5" /></span><dd className="mt-3 text-2xl font-semibold">{n}</dd><dt className="text-sm text-muted"><Link href={href} className="after:absolute after:inset-0">{label}</Link></dt></div>
          ))}
        </dl>
      </div>

      <h2 className="mt-9">Precisa da sua atenção</h2>
      {h.choose.length + h.proposals.length + h.confirm.length + h.review.length + h.occurrences === 0 && !unsigned && <p className="mt-3 bg-white p-6 text-muted">Tudo em dia. Candidatos e entregas para confirmar aparecem aqui.</p>}
      <ul className="mt-3 grid gap-3">
        {unsigned && <Todo href="/conta/contrato" title="Aceitar o contrato da Mlog" text="Leia e aceite para publicar serviços." />}
        {h.confirm.map((s) => <Todo key={s.id} href={`/conta/servicos/${s.id}`} title={`Confirmar e avaliar o serviço nº ${s.code}`} text={`${s.modality}, ${route(s)}. Confira o comprovante.`} />)}
        {h.review.map((s) => <Todo key={s.id} href={`/conta/servicos/${s.id}`} title={`Avaliar ${s.professional}`} text={`Serviço nº ${s.code}, ${s.modality}. A nota conta pontos para a pessoa.`} />)}
        {h.proposals.map((s) => <Todo key={`p-${s.id}`} href={`/conta/servicos/${s.id}`} title={`Proposta de valor no serviço nº ${s.code}`} text={`${s.modality}, ${route(s)}. Aceite ou recuse.`} />)}
        {h.choose.map((s) => <Todo key={s.id} href={`/conta/servicos/${s.id}`} title={s.candidates === 1 ? "1 candidato para escolher" : `${s.candidates} candidatos para escolher`} text={`Nº ${s.code}, ${s.modality}, ${route(s)}, ${dateTime(s.starts_at)}`} />)}
        {h.occurrences > 0 && <Todo href="/conta/ocorrencias" title={h.occurrences === 1 ? "1 ocorrência em aberto" : `${h.occurrences} ocorrências em aberto`} text="Veja o que foi registrado nos seus serviços." />}
      </ul>

      <h2 className="mt-9">Próximos 14 dias</h2>
      {h.next.length === 0 && <p className="mt-3 bg-white p-6 text-muted">Nenhum serviço marcado. <Link href="/conta/servicos/novo" className="underline">Publicar um serviço</Link></p>}
      <ol className="mt-3 grid gap-3">
        {[...days].map(([day, list]) => (
          <li key={day} className="bg-white p-5 sm:grid sm:grid-cols-[11rem_1fr] sm:gap-5"><h3 className="flex items-center gap-2 first-letter:uppercase"><CalendarDays aria-hidden className="size-5 shrink-0 text-brand-dark" /><span className="inline-block first-letter:uppercase">{day}</span></h3>
            <ul className="divide-y divide-line max-sm:mt-2">{list.map((s) => <li key={s.id}><Link href={`/conta/servicos/${s.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 hover:text-brand-dark sm:first:pt-0"><span><span className="block font-semibold">{route(s)}</span><span className="block text-sm text-muted">{s.modality}, {s.professional ?? "sem profissional"}</span></span><StatusBadge status={s.status} unit={s.unit} late={s.late} /></Link></li>)}</ul></li>
        ))}
      </ol>
      <nav aria-label="Mais opções" className="mt-9 grid gap-3 grid-cols-2 md:hidden">{([["/conta/veiculos", "Veículos", Truck], ["/conta/favoritos", "Favoritos", Star], ["/conta/ocorrencias", "Ocorrências", AlertTriangle], ["/conta/contrato", "Contrato", FileSignature], ["/conta/relatorios", "Relatórios", ChartColumn], ["/conta/perfil", "Meu perfil", UserRound]] as const).map(([h, l, Icon]) => <Link key={h} href={h} className="flex min-h-14 items-center gap-3 bg-white px-5 font-medium"><Icon aria-hidden className="size-5 text-brand-dark" />{l}</Link>)}</nav>
    </>
  );
}
const Todo = ({ href, title, text }: { href: string; title: string; text: string }) => <li><Link href={href} className="flex items-center justify-between gap-4 rounded-3xl border border-[#f3c9a6] bg-peach p-5"><span><span className="block font-semibold">{title}</span><span className="block text-muted">{text}</span></span><ChevronRight aria-hidden className="shrink-0" /></Link></li>;
