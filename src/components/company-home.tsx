import { AlertTriangle, Building2, Calculator, CalendarDays, ChartColumn, Check, CheckCircle2, ChevronRight, CircleDollarSign, Clock, ClipboardList, FileSignature, Plus, Star, Truck, UserRound, UsersRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { PushAlerts } from "./push-alerts";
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
  const [home, b, contract, accepted, open, region] = await Promise.all([db.rpc("company_home"), loadBalances("company", companyId), db.from("contract_versions").select("id").eq("audience", "company").not("published_at", "is", null).order("number", { ascending: false }).limit(1).maybeSingle(), db.from("contract_acceptances").select("version_id").eq("company_id", companyId), db.rpc("can_publish", { p_company: companyId }), db.rpc("company_region")]);
  for (const x of [home, contract, accepted, open, region]) if (x.error) throw x.error;
  const unsigned = !!contract.data && !accepted.data!.some((a) => a.version_id === contract.data!.id);
  const h = home.data as Home, free = b.company_credit ?? 0, held = b.company_reserved ?? 0;
  const days = Map.groupBy(h.next, (s) => weekday(s.starts_at));
  return (
    <>
      <section className="-mx-4 -mt-5 bg-[#0c2a46] px-4 pb-10 pt-1 text-white sm:-mt-8 lg:hidden">
        <div className="flex items-center justify-between gap-3"><h2 className="text-sm! font-normal! tracking-normal! text-[#dbe4ec]">Minhas finanças</h2><Link href="/conta/extrato" className="flex min-h-11 items-center gap-1 text-sm">Ver extrato<ChevronRight aria-hidden className="size-4" /></Link></div>
        <p className="text-[1.6rem] font-semibold leading-tight tabular-nums">{money(free)}</p>
        <p className="mt-1 text-sm text-[#dbe4ec]">Saldo disponível. Reservado em serviços: <span className="tabular-nums">{money(held)}</span></p>
        <ul aria-label="Atalhos" className="mt-4 grid grid-cols-4 gap-2 text-center text-xs">{([["/conta/servicos/novo", Plus, "Contratar"], ...(open.data ? [["/conta/extrato/saldo?adicionar=1", CircleDollarSign, "Adicionar saldo"]] : []), ["/conta/simulador", Calculator, "Simular custo"], ["/conta/veiculos", Truck, "Veículos"]] as [string, LucideIcon, string][]).map(([href, Icon, label], i) => <li key={href}><Link href={href} className="flex flex-col items-center gap-1.5 transition-transform active:scale-95 motion-reduce:transform-none"><span className={`grid size-12 place-items-center rounded-2xl ${i ? "bg-white/12" : "bg-brand text-ink"}`}><Icon aria-hidden className="size-5.5" strokeWidth={1.8} /></span>{label}</Link></li>)}</ul>
        {!open.data && <p className="mt-4 rounded-2xl bg-white/12 p-3 text-sm">Os depósitos ainda não abriram. Não envie dinheiro por enquanto.</p>}
      </section>
      <div className="max-lg:relative max-lg:-mx-4 max-lg:-mt-5 max-lg:rounded-t-[1.75rem] max-lg:bg-sheet max-lg:px-4 max-lg:pt-5">
      {!contact.contact_confirmed_at && <ContactPrompt contact={contact} email={email} />}
      <PushAlerts compact />
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="max-lg:sr-only"><h1>Olá, {contact.full_name.split(" ")[0] || name}</h1><p className="mt-1 text-muted">{name}</p></div><Link href="/conta/servicos/novo" className="btn-main max-lg:hidden!"><Plus aria-hidden className="size-5" />Contratar profissional</Link></div>
      <div className="grid items-start gap-6 lg:mt-6 xl:grid-cols-[1fr_21rem]">
      <aside aria-label="Minhas finanças" className="hidden gap-4 lg:grid md:grid-cols-2 xl:order-2 xl:grid-cols-1">
        <section className="bg-white p-5">
          <div className="flex items-center justify-between gap-3"><h2 className="text-lg!">Minhas finanças</h2><Link href="/conta/extrato" className="flex min-h-11 items-center font-medium text-brand-dark">Ver extrato</Link></div>
          <p className="mt-1 text-sm text-muted">Saldo disponível</p><p className="text-2xl font-semibold tabular-nums">{money(free)}</p>
          <div aria-hidden className="mt-4 flex h-2 overflow-hidden rounded-full bg-[#e3e8ee]">{held + free > 0 && <><span className="bg-[#12806a]" style={{ width: `${(free / (free + held)) * 100}%` }} /><span className="flex-1 bg-brand" /></>}</div>
          <dl className="mt-4 grid gap-2 text-[0.95rem]">{([["Disponível", free, "bg-[#12806a]"], ["Reservado em serviços", held, "bg-brand"]] as const).map(([l, v, dot]) => <div key={l} className="flex items-center gap-2"><span aria-hidden className={`size-2.5 rounded-full ${dot}`} /><dt>{l}</dt><dd className="ml-auto font-semibold tabular-nums">{money(v)}</dd></div>)}</dl>
          {open.data ? <Link href="/conta/extrato/saldo?adicionar=1" className="btn-main mt-5 w-full">Adicionar saldo</Link> : <p className="mt-4 rounded-2xl bg-peach p-4 text-sm">Os depósitos ainda não abriram. Não envie dinheiro por enquanto.</p>}
        </section>
        <section className="bg-white p-5"><h2 className="text-lg!">Quanto custa contratar?</h2><p className="mt-1 text-muted">Veja o valor do profissional, a taxa e o total antes de publicar.</p><Link href="/conta/simulador" className="btn-line mt-4 w-full"><Calculator aria-hidden className="size-5" />Simular custo</Link></section>
      </aside>
      <div className="min-w-0 xl:order-1">
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {([[ClipboardList, "Serviços abertos", h.open, "/conta/servicos", "bg-[#ffe6d3] text-[#a84300]"], [Truck, "Em andamento", h.running, "/conta/servicos?situacao=in_progress", "bg-[#dfeaf5] text-[#17466f]"], [Clock, "Em atraso", h.late, "/conta/servicos?atraso=1", h.late ? "bg-red-100 text-red-900" : "bg-[#fcedc2] text-[#735000]"], [CheckCircle2, "Concluídos no mês", h.done_month, "/conta/servicos?grupo=encerrados", "bg-[#d9f0ea] text-[#0b6455]"]] as const).map(([Icon, label, n, href, tone]) => (
            <div key={label} className="relative bg-white p-5 max-lg:grid max-lg:grid-cols-[auto_1fr] max-lg:items-center max-lg:gap-x-3 max-lg:p-3!"><span aria-hidden className={`row-span-2 grid size-10 place-items-center rounded-xl ${tone}`}><Icon className="size-5" /></span><dd className="text-2xl font-semibold leading-tight lg:mt-3">{n}</dd><dt className="text-sm text-muted max-lg:text-xs"><Link href={href} className="after:absolute after:inset-0">{label}</Link></dt></div>
          ))}
      </dl>
      {(!open.data || !contract.data || unsigned) && <Opening signed={!!contract.data && !unsigned} contract={!!contract.data} open={!!open.data} />}
      <Region r={region.data as RegionInfo} />

      <h2 className="mt-8">Precisa da sua atenção</h2>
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
      </div>
      </div>
      <nav aria-label="Mais opções" className="mt-7 grid grid-cols-3 gap-2.5 lg:hidden">{([["/conta/veiculos", "Veículos", Truck], ["/conta/favoritos", "Favoritos", Star], ["/conta/ocorrencias", "Ocorrências", AlertTriangle], ["/conta/contrato", "Contrato", FileSignature], ["/conta/relatorios", "Relatórios", ChartColumn], ["/conta/perfil", "Meu perfil", UserRound]] as const).map(([h, l, Icon]) => <Link key={h} href={h} className="flex min-h-20 flex-col items-center justify-center gap-1.5 bg-white px-1 text-center text-sm font-medium"><Icon aria-hidden className="size-5.5 text-brand-dark" />{l}</Link>)}</nav>
      </div>
    </>
  );
}
const Todo = ({ href, title, text }: { href: string; title: string; text: string }) => <li><Link href={href} className="flex items-center justify-between gap-4 rounded-3xl border border-[#f3c9a6] bg-peach p-5 max-lg:rounded-2xl max-lg:p-4"><span><span className="block font-semibold">{title}</span><span className="block text-muted">{text}</span></span><ChevronRight aria-hidden className="shrink-0" /></Link></li>;

/** O caminho até a primeira contratação, com a situação real de cada passo. */
function Opening({ contract, signed, open }: { contract: boolean; signed: boolean; open: boolean }) {
  const steps: [string, string, boolean, string | null][] = [
    ["Cadastro", "Aprovado", true, null],
    ["Contrato", signed ? "Aceito" : contract ? "Leia e aceite" : "A Mlog está preparando", signed, contract && !signed ? "/conta/contrato" : null],
    ["Saldo e contratação", open ? "Abertos" : "Abrem em breve", open, open ? "/conta/servicos/novo" : null],
  ];
  return (
    <section className="mt-4 bg-white p-5"><h2 className="text-lg!">Sua conta está quase pronta</h2>
      <ol className="mt-4 grid gap-4 sm:grid-cols-3">{steps.map(([name, text, ok, href], i) => <li key={name} className="flex items-center gap-3"><span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-full font-semibold ${ok ? "bg-[#12806a] text-white" : "bg-peach text-brand-dark"}`}>{ok ? <Check className="size-5" /> : i + 1}</span><span><span className="block font-semibold">{name}</span>{href ? <Link href={href} className="flex min-h-11 items-center text-brand-dark underline underline-offset-4">{text}</Link> : <span className="block text-muted">{text}</span>}</span></li>)}</ol>
    </section>
  );
}

type RegionInfo = { city: string | null; served: boolean; driver: number; helper: number; carrier: number };
/** Profissionais aprovados que atendem a cidade da empresa. O desenho é ilustrativo: não mostra a posição de ninguém. */
function Region({ r }: { r: RegionInfo }) {
  const groups = ([["motorista", "motoristas", r.driver, UserRound], ["ajudante", "ajudantes", r.helper, UsersRound], ["veículo com motorista", "veículos com motorista", r.carrier, Truck]] as const).filter(([, , n]) => n > 0);
  return (
    <section className="mt-4 overflow-hidden bg-white sm:grid sm:grid-cols-[2fr_3fr]">
      <div aria-hidden className="relative h-36 bg-[#e9eff4] sm:h-full sm:min-h-52">
        <svg viewBox="0 0 320 210" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full"><g stroke="#fff" strokeWidth="9" fill="none"><path d="M-10 52H330M-10 158H330M62-10V220M150-10V220M252-10V220" /><path d="M-10 190C70 170 120 110 190 104S290 60 330 10" stroke="#0c2a46" strokeWidth="15" /></g><path d="M-10 190C70 170 120 110 190 104S290 60 330 10" stroke="#f47a20" strokeWidth="2.5" strokeDasharray="11 9" fill="none" /><rect x="76" y="66" width="60" height="38" rx="6" fill="#d5e4dc" /><rect x="166" y="124" width="70" height="24" rx="6" fill="#d9e1e8" /></svg>
        <span className="absolute left-1/2 top-1/2 grid size-14 -translate-1/2 place-items-center rounded-2xl bg-[#0c2a46] text-white shadow-lg"><Building2 className="size-7" /></span>
      </div>
      <div className="p-5 sm:p-6"><h2 className="text-lg!">{r.city ? `Profissionais em ${r.city}` : "Profissionais na sua cidade"}</h2>
        {!r.city ? <><p className="mt-1 text-muted">Informe o endereço da empresa para ver quem atende a sua cidade.</p><Link href="/conta" className="btn-line mt-4">Cadastrar endereço</Link></>
          : groups.length ? <><p className="mt-1 text-muted">Cadastros aprovados que atendem a cidade:</p><ul className="mt-3 grid gap-2">{groups.map(([one, many, n, Icon]) => <li key={one} className="flex items-center gap-3"><Icon aria-hidden className="size-5 text-brand-dark" /><span><strong className="font-semibold">{n}</strong> {n === 1 ? one : many}</span></li>)}</ul>{r.carrier > 0 && <Link href="/conta/veiculos" className="btn-line mt-4">Ver veículos</Link>}</>
          : <p className="mt-1 text-muted">Ainda não há profissional aprovado atendendo a cidade. Estamos cadastrando.</p>}
      </div>
    </section>
  );
}
