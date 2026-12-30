import { courseTitle } from "@/lib/courses";
import { workText, type Work } from "@/lib/work";
import { Avatar } from "@/components/avatar";
import { Phone, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { dateTime, money, percent, phone } from "@/lib/format";
import { answerChoice, cancelService, chooseProfessional, confirmDelivery, leaveService, releasePayment, reviewService, reportOccurrence, answerProposal, setLoadDocs, resolveOccurrence, startService } from "@/lib/service-actions";
import { statusLabel } from "@/lib/service-status";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "./action-form";
import { ContractText } from "./contract-text";
import { FavoriteButton } from "./favorite";
import { contractRecord, type ServiceContract } from "@/lib/service-contract";
import { levelOf } from "@/lib/levels";
import { Card, Input, Select } from "./fields";
import { InvoiceCard, type Invoice } from "./invoice";
import { Facts } from "./registration";
import { RouteButton } from "./route-button";
import { priceText, Progress, route, StatusBadge, stopsText, type ServiceCard } from "./service-parts";
import { LoadTags, TermList } from "./load-terms";
import { IncidentFiles, IncidentForm } from "./incident-form";
import { incidentRows, incidentTitle, type Incident } from "@/lib/incidents";
import { StarInput } from "./stars";
import { ProofForm } from "./proof-form";
import { OperationTag, Reveal, Simulator, Tag } from "./wallet";
import { openDispute, resolveDispute, retryOperation } from "@/lib/wallet-actions";
import { moneyStages, type ServiceMoney } from "@/lib/wallet";

type Detail = Omit<ServiceCard, "professional"> & {
  toll_voucher: string | null; insurer: string | null; policy: string | null; offer_price_cents: number | null; favorite: boolean | null; company_id: string; professional_id: string | null; invoice: string | null; fee_cents: number | null; total_cents: number | null; free_cancel_hours: number; late_cancel_bp: number | null; release_days: number; requires_invoice: boolean;
  payment: string | null; released: boolean; company_contact: { name: string | null; phone: string | null } | null; professional: { name: string; phone: string | null; cnh: string | null; photo: number | null } | null; plate: string | null; rating: number | null; rating_comment: string | null;
  history: { to: string; reason: string | null; at: string }[]; stubs: number | null; stub_note: string | null; proofs: { id: string; receiver: string | null; at: string }[]; occurrences: (Incident & { id: string; description: string; resolution: string | null; at: string; files: string[] })[];
};
type Proposal = { id: string; name: string; reason: string; unit_price_cents: number; points: number; rating: number | null; quote: { contracted_cents: number; fee_cents: number; total_cents: number } } & Work;
type Candidate = { favorite: boolean; recent_days: number; id: string; name: string; city: string | null; cnh: string | null; vehicle: string | null; applied: boolean; onboarded: boolean; courses: string[]; photo: number | null; points: number; rating: number | null } & Work;
export type Role = "company" | "professional" | "operations" | "finance" | "admin";
const severities: Record<string, string> = { low: "Baixa", medium: "Média", high: "Alta" };
/** Para onde ir agora: a coleta antes de começar, e depois cada bairro ou cidade das entregas. */
function places(s: Detail) {
  const at = (where: string, city: string | null) => ({ name: `${where}, ${city}`, address: `${where}, ${city}, BA` });
  if (s.status !== "in_progress" || (!s.destination && !s.stops)) return [at(s.origin, s.origin_city)];
  if (!s.stops) return [at(s.destination!, s.destination_city)];
  return (s.cities ?? [{ city: s.destination_city ?? s.origin_city, areas: s.areas }]).flatMap((c) => {
    const areas = [...new Set((c.areas ?? "").split(/[,;]/).map((a) => a.trim()).filter(Boolean))];
    return areas.length ? areas.map((a) => at(a, c.city)) : [{ name: c.city, address: `${c.city}, BA` }];
  });
}
const tel = (p: string | null | undefined) => p && <a className="underline" href={`tel:+55${p}`}>{phone(p)}</a>;
export const score = (c: { points: number; rating: number | null } & Work) => `${levelOf(c.points).name}, ${c.points} pontos, ` + (c.rating ? `nota ${Number(c.rating).toLocaleString("pt-BR")}, ` : "sem avaliação, ") + `${workText(c)}`;

const quick = "card flex min-h-22 flex-1 flex-col items-center justify-center gap-1.5 px-1.5 py-3 text-center text-sm font-medium leading-tight";
export async function ServiceDetail({ id, roles }: { id: string; roles: Role[] }) {
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await createClient();
  const [{ data, error }, cash, paper, notes] = await Promise.all([db.rpc("service_view", { p_id: id }), db.rpc("service_money", { p_id: id }), db.rpc("service_contract", { p_service: id }), db.from("service_invoices").select("id, number, amount_cents, status, review_note, created_at").eq("service_id", id).order("created_at", { ascending: false })]);
  if (error) throw error;
  if (cash.error) throw cash.error;
  if (paper.error) throw paper.error;
  if (notes.error) throw notes.error;
  const contract = paper.data as ServiceContract | null;
  if (!data) notFound();
  const m = cash.data as ServiceMoney, disputed = !!m.dispute && !m.dispute.resolution, s = data as Detail, company = roles.includes("company"), professional = roles.includes("professional"), ops = roles.includes("operations") || roles.includes("admin"), finance = roles.includes("finance") || roles.includes("admin");
  const hid = <input type="hidden" name="id" value={id} />;
  const open = s.status === "available" || s.status === "negotiating", active = ["awaiting_pickup", "in_progress", "delivered"].includes(s.status), settled = s.status === "awaiting_payment" || s.status === "paid";
  const canCancel = (company && (open || s.status === "professional_selected" || s.status === "awaiting_pickup")) || (ops && (open || s.status === "professional_selected" || active));
  const noToll = !!s.load_kind && s.toll === "company" && !s.toll_voucher, noPolicy = !!s.load_kind && !s.policy, waiting = [noToll && "a empresa registrar o vale-pedágio", noPolicy && (s.insurance_by === "driver" ? "o motorista informar o seguro" : "a empresa informar o seguro")].filter(Boolean) as string[];
  const hasStubs = s.kind !== "helper_daily", asksToll = (company || ops) && s.toll === "company", asksPolicy = ops || (s.insurance_by === "driver" ? professional : company);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3"><h1 className="text-3xl">Serviço nº {s.code}</h1><StatusBadge status={s.status} unit={s.unit} late={s.late} /><LoadTags service={s as unknown as ServiceCard} /></div>
      <p className="mt-1 text-lg">{s.modality}: {route(s)}</p>
      <Progress status={s.status} unit={s.unit} />
      {professional && active && (
        <div className="mt-5 flex gap-2.5">
          {s.status !== "delivered" && <RouteButton className={quick} places={places(s)} label={s.status !== "in_progress" ? s.destination || s.stops ? "Rota até a coleta" : "Rota até o local" : s.stops ? "Rota das entregas" : s.destination ? "Rota até a entrega" : "Rota até o local"} />}
          {s.company_contact?.phone && <a className={quick} href={`tel:+55${s.company_contact.phone}`}><Phone aria-hidden className="size-6 text-brand-dark" strokeWidth={1.8} />Ligar para a empresa</a>}
          <Link className={quick} href={`/conta/ocorrencias/nova?servico=${id}`}><TriangleAlert aria-hidden className="size-6 text-brand-dark" strokeWidth={1.8} />Registrar ocorrência</Link>
        </div>)}

      {(company || ops) && open && s.kind === "freight" && <Proposals id={id} service={s} company={company} />}
      {(company || ops) && open && <Candidates id={id} company={company} />}
      {(company || ops) && s.status === "professional_selected" && <Card title="Aguardando resposta" intro={`${s.professional!.name} recebeu o convite e precisa aceitar ou recusar.`}>{null}</Card>}
      {(professional || ops) && s.status === "professional_selected" && <Answer service={s} ops={ops} contract={contract} />}
      {s.load_kind && (company || professional || ops) && (open || s.status === "professional_selected" || s.status === "awaiting_pickup") && (asksToll || s.insurance_by) && (asksToll || asksPolicy) && (
        <Card title={asksToll && asksPolicy ? "Vale-pedágio e seguro" : asksToll ? "Vale-pedágio" : "Seguro da carga"} intro="O motorista só pode iniciar com estes dados registrados. A contratação é feita fora da plataforma.">
          <ActionForm action={setLoadDocs} button="Salvar" className="grid max-w-3xl gap-4 sm:grid-cols-3">{hid}
            {asksToll && <Input name="toll_voucher" label="Comprovante do vale-pedágio" maxLength={60} defaultValue={s.toll_voucher ?? undefined} required={!asksPolicy} />}
            {asksPolicy && <><Input name="insurer" label="Seguradora" maxLength={100} defaultValue={s.insurer ?? undefined} required={!asksToll} /><Input name="policy" label="Número da apólice" maxLength={60} defaultValue={s.policy ?? undefined} required={!asksToll} /></>}
          </ActionForm></Card>)}
      {(professional || ops) && s.status === "awaiting_pickup" && (
        <Card title="Iniciar serviço" intro={waiting.length ? `Falta ${new Intl.ListFormat("pt-BR").format(waiting)}.` : s.unit === "per_day" ? "Registre quando chegar ao local de trabalho." : "Registre quando fizer a coleta."}>
          {!waiting.length && <ActionForm action={startService} button="Registrar início" tone="btn-main" className="hidden">{hid}</ActionForm>}
          <details className="mt-3"><summary className="flex min-h-11 cursor-pointer items-center underline">Desistir do serviço</summary><ActionForm action={leaveService} button="Confirmar desistência" className="grid max-w-md gap-3">{hid}<Input id="leave" name="reason" label="Motivo (a empresa vai ver)" required minLength={5} maxLength={500} /></ActionForm></details>
        </Card>)}
      {professional && (s.status === "in_progress" || s.status === "delivered") && <Card title={s.status === "delivered" ? "Enviar mais fotos" : "Concluir serviço"} intro={s.status === "delivered" ? "Faltou alguma foto? Envie aqui." : hasStubs ? "Envie a foto de todos os canhotos assinados. Sem eles, o serviço não é concluído." : "Envie a folha de diárias assinada."}><ProofForm serviceId={id} stubs={hasStubs} stops={s.stops ?? null} done={s.status === "delivered"} /></Card>}
      {disputed && <Card title="Serviço em contestação" intro={`Aberta em ${dateTime(m.dispute!.at)}. O pagamento espera a decisão da Mlog.`}><p className="break-words">{m.dispute!.reason}</p>
        {ops && <ActionForm action={resolveDispute} button="Resolver contestação" className="mt-4 grid max-w-md gap-4">{hid}<Select name="outcome" label="Decisão" empty="Escolha" required options={[{ value: "paid", label: "Confirmar o serviço e pagar o profissional" }, { value: "cancelled", label: "Cancelar e devolver o valor à empresa" }]} /><Input id="dispute-note" name="note" label="Explicação para as partes" required minLength={5} maxLength={500} /></ActionForm>}</Card>}
      {(company || (ops && !disputed)) && s.status === "delivered" && (
        <Card title={company ? "Confirmar e avaliar" : "Confirmar serviço"} intro={company ? `Confira ${hasStubs ? "os canhotos" : "o comprovante"} antes. A confirmação não pode ser desfeita.${m.confirm_by && !disputed ? ` Sem confirmação nem contestação, o serviço será confirmado em ${dateTime(m.confirm_by)}.` : ""}` : "Use quando a empresa não responder. O motivo fica no histórico."}>
          <ActionForm action={confirmDelivery} button="Confirmar serviço" className="grid max-w-md gap-4">{hid}{company && <StarInput />}<Input name="comment" label={company ? "Comentário (opcional)" : "Motivo da confirmação pela MLOG"} required={!company} maxLength={500} /></ActionForm>
          {company && !disputed && <Reveal label="Algo deu errado? Contestar"><ActionForm action={openDispute} button="Abrir contestação" tone="btn-line" className="grid max-w-md gap-3">{hid}<Input id="dispute" name="reason" label="O que aconteceu (o profissional vai ver)" required minLength={5} maxLength={500} /></ActionForm></Reveal>}</Card>)}
      {company && settled && !s.rating && s.professional && <Card title="Avaliar profissional" intro={`Como foi o serviço de ${s.professional.name}? A nota conta pontos para a pessoa e não pode ser trocada.`}><ActionForm action={reviewService} button="Enviar avaliação" className="grid max-w-md gap-4">{hid}<StarInput /><Input name="comment" label="Comentário (opcional)" maxLength={500} /></ActionForm></Card>}
      {(professional || ops || finance) && s.requires_invoice && (s.status === "delivered" || settled) && (notes.data!.length > 0 || !s.released) && <InvoiceCard service={id} code={Number(s.code)} cents={s.unit_price_cents * s.units} freight={s.kind === "freight"} list={notes.data as Invoice[]} canSend={professional && !s.released} finance={finance} />}
      {finance && s.status === "awaiting_payment" && !s.released && <Card title="Liberar valor" intro={`${s.requires_invoice ? (s.invoice ? `Nota fiscal ${s.invoice} aprovada. ` : "Falta aprovar a nota fiscal do prestador. ") : ""}${s.release_days ? `Prazo de ${s.release_days} dias após a confirmação.` : "Sem prazo de espera."}`}>{(!s.requires_invoice || s.invoice) && <ActionForm action={releasePayment} button="Liberar valor" className="hidden">{hid}</ActionForm>}</Card>}

      <Card title="Detalhes">
        <Facts items={[
          ...(company ? [] : [["Empresa", s.company]] as [string, React.ReactNode][]), [s.unit === "per_day" && !s.stops ? "Local de trabalho" : "Coleta", `${s.origin}, ${s.origin_city}`], ...(s.stops ? [["Entregas", `${stopsText(s)}${s.destination_city ? ` em ${s.destination_city}` : ""}`], [s.cities ? "Cidades e bairros" : "Bairros", s.areas]] as [string, React.ReactNode][] : s.destination ? [["Entrega", `${s.destination}, ${s.destination_city}`]] as [string, React.ReactNode][] : []),
          ["Início", dateTime(s.starts_at)], ["Término previsto", dateTime(s.due_at)], ...(s.vehicle_type ? [["Veículo", [s.vehicle_type, s.plate].filter(Boolean).join(", ")], ["CNH mínima", s.cnh]] as [string, React.ReactNode][] : []),
          ...(s.weight_kg ? [["Peso", `${Number(s.weight_kg).toLocaleString("pt-BR")} kg`]] as [string, React.ReactNode][] : []), ...(s.volume_m3 ? [["Volume", `${Number(s.volume_m3).toLocaleString("pt-BR")} m³`]] as [string, React.ReactNode][] : []),
          ...(s.professional ? [["Profissional", <span key="pro" className="flex items-center gap-3">{!professional && <Avatar id={s.professional_id!} version={s.professional.photo} name={s.professional.name} className="size-12" />}{s.professional.name}</span>], ...(s.professional.phone ? [["Telefone do profissional", tel(s.professional.phone)]] : [])] as [string, React.ReactNode][] : []),
          ...(!company && s.company_contact?.phone ? [["Contato na empresa", <span key="c">{s.company_contact.name}, {tel(s.company_contact.phone)}</span>]] as [string, React.ReactNode][] : []), ...(s.notes ? [["Observações", <span key="n" className="whitespace-pre-line">{s.notes}</span>]] as [string, React.ReactNode][] : []),
        ]} />
        {contract?.accepted_at && <details className="mt-4 rounded-2xl border border-line p-4"><summary className="cursor-pointer font-semibold">Contrato do serviço, aceito em {dateTime(contract.accepted_at)}</summary><div className="mt-3"><ContractText body={contract.body} /></div><dl className="mt-5 grid gap-2 border-t border-line pt-4">{contractRecord(contract).map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="break-all">{v}</dd></div>)}</dl><a href={`/exportar/contrato-servico/${id}`} className="btn-line mt-4">Baixar em PDF</a></details>}
        {company && s.professional && <FavoriteButton id={s.professional_id!} name={s.professional.name} on={!!s.favorite} />}
        {!(professional && s.status === "professional_selected") && <TermList service={s as unknown as ServiceCard} />}
      </Card>
      <Card title="Valores">
        <p className="mb-4 flex flex-wrap items-center gap-2"><Tag of={moneyStages[m.stage]} />{m.test && <span className="text-muted">Conta de teste, sem dinheiro real</span>}</p>
        <dl className="max-w-md">
          <Line label={s.unit !== "per_service" ? priceText(s) : "Valor do profissional"} value={money(s.value_cents)} />
          {s.offer_price_cents && <p className="text-muted">Proposta aceita. A oferta era de {money(s.offer_price_cents)}.</p>}
          {s.fee_cents !== null && <><Line label="Taxa MLOG" value={money(s.fee_cents)} /><Line label="Total para a empresa" value={money(s.total_cents!)} strong /></>}
        </dl>
        {settled && <p className="mt-3">{s.payment === "paid" ? "Pagamento concluído." : s.released ? "Valor liberado, aguardando pagamento." : "Valor confirmado, aguardando liberação."}</p>}
        {m.operation?.finance && <div className="mt-4"><p className="flex flex-wrap items-center gap-2">Pagamento ao profissional <OperationTag status={m.operation.status} /></p>{m.operation.error && <p className="mt-1">{m.operation.error}</p>}{m.operation.status === "failed" && <ActionForm action={retryOperation} button="Tentar pagar de novo" className="hidden"><input type="hidden" name="id" value={m.operation.id} /></ActionForm>}<Simulator staff op={{ ...m.operation, environment: m.operation.environment as "simulation", kind: "payout" }} /></div>}
        {s.rating && <p className="mt-3">Avaliação da empresa: {s.rating} de 5{s.rating_comment && `. ${s.rating_comment}`}</p>}
      </Card>
      {s.proofs.length > 0 && <Card title={hasStubs ? "Canhotos" : "Comprovantes"}>
        {s.stubs !== null && <p className="font-semibold">{s.stubs} {s.stubs === 1 ? "canhoto informado" : "canhotos informados"}{s.stops ? `, para ${s.stops} ${s.stops === 1 ? "entrega" : "entregas"}` : ""}</p>}
        {s.stub_note && <p className="mt-2 rounded-2xl bg-amber-50 p-3 break-words text-amber-950"><span className="font-semibold">Canhotos que faltam:</span> {s.stub_note}</p>}
        <ul className="divide-y divide-line">{s.proofs.map((p, i) => <li key={p.id} className="flex flex-wrap items-center gap-x-4 py-1"><a href={`/documentos/${p.id}`} target="_blank" className="inline-flex min-h-11 items-center underline">{hasStubs ? `Abrir foto ${i + 1}` : `Abrir comprovante${s.proofs.length > 1 ? ` ${i + 1}` : ""}`}</a><span>{p.receiver && `${p.receiver}, `}{dateTime(p.at)}</span></li>)}</ul></Card>}
      {s.occurrences.length > 0 || ((company || professional || ops) && (active || settled)) ? (
        <Card id="ocorrencias" title="Ocorrências">
          {s.occurrences.length === 0 && <p className="text-muted">Nenhuma ocorrência registrada.</p>}
          <ul className="divide-y divide-line">{s.occurrences.map((o) => <li key={o.id} className="py-3"><p><strong>{incidentTitle(o)}</strong>, registrada em {dateTime(o.at)}</p>{incidentRows(o).length > 0 && <dl className="my-2 flex flex-wrap gap-x-6 gap-y-1">{incidentRows(o).map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-sm text-muted">{k}</dt><dd className="break-words">{v}</dd></div>)}</dl>}<p className="break-words">{o.description}</p>{o.files.length > 0 && <p className="flex flex-wrap gap-x-4">{o.files.map((f, i) => <a key={f} href={`/documentos/${f}`} target="_blank" className="inline-flex min-h-11 items-center underline">Arquivo {i + 1}</a>)}</p>}{!o.resolution && (company || professional || ops) && <IncidentFiles id={o.id} />}{o.resolution ? <p>Solução: {o.resolution}</p> : ops ? <div className="mt-2"><ActionForm action={resolveOccurrence} button="Resolver" className="grid max-w-md gap-3"><input type="hidden" name="id" value={o.id} /><Input id={`res-${o.id}`} name="resolution" label="Solução" required minLength={5} maxLength={500} /></ActionForm></div> : <p className="text-muted">Em análise pela MLOG.</p>}</li>)}</ul>
          {(company || professional || ops) && (active || settled) && <details className="mt-3"><summary className="flex min-h-11 cursor-pointer items-center underline">Registrar problema, sinistro ou infração</summary><div className="mt-3"><IncidentForm serviceId={id} base={ops ? "/admin/servicos" : "/conta/servicos"} /></div></details>}
          {(company || professional || ops) && (active || settled) && <details><summary className="flex min-h-11 cursor-pointer items-center underline">Registrar outro problema</summary><ActionForm action={reportOccurrence} button="Registrar" resetOnOk className="grid max-w-md gap-3">{hid}<Select name="severity" label="Gravidade" defaultValue="medium" options={Object.entries(severities).map(([value, label]) => ({ value, label }))} /><Input name="description" label="O que aconteceu" required minLength={5} maxLength={500} /></ActionForm></details>}
        </Card>) : null}
      <Card title="Histórico"><ol className="grid gap-2">{s.history.map((h, i) => <li key={i}><strong>{statusLabel(h.to, s.unit)}</strong>, {dateTime(h.at)}{h.reason && <span className="block break-words text-muted">{h.reason}</span>}</li>)}</ol></Card>
      {canCancel && <Card title="Cancelar serviço" intro={s.late_cancel_bp ? `Depois do aceite, cancelar com menos de ${s.free_cancel_hours} horas para o início gera multa de ${percent(s.late_cancel_bp)} para a empresa. O restante volta para o saldo.` : "Se houver valor reservado, ele volta inteiro para o saldo da empresa."}><details><summary className="flex min-h-11 cursor-pointer items-center underline">Cancelar este serviço</summary><ActionForm action={cancelService} button="Confirmar cancelamento" className="grid max-w-md gap-3">{hid}<Input id="cancel" name="reason" label="Motivo" required minLength={5} maxLength={500} /></ActionForm></details></Card>}
    </>
  );
}
const Line = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => <div className={`flex justify-between gap-4 py-2 ${strong ? "border-t-2 border-ink text-xl font-semibold" : ""}`}><dt>{label}</dt><dd className="tabular-nums">{value}</dd></div>;

async function Proposals({ id, service: s, company }: { id: string; service: Detail; company: boolean }) {
  const { data, error } = await (await createClient()).rpc("service_offers", { p_service: id });
  if (error) throw error;
  const rows = data as Proposal[];
  if (!rows.length) return null;
  return (
    <Card title="Propostas de valor" intro="Estas pessoas aceitam a carga por um valor maior. O preço só muda se você aceitar, e o total é reservado do saldo.">
      <ul className="divide-y divide-line">{rows.map((p) => <li key={p.id} className="py-4"><p className="text-lg font-semibold">{p.name}</p><p className="text-muted">{score(p)}</p><p className="mt-2 break-words">{p.reason}</p>
        <dl className="mt-2 max-w-md"><Line label={`Pede ${s.unit === "per_day" ? "por diária" : s.unit === "per_stop" ? "por entrega" : "pela carga"} (a oferta é ${money(s.unit_price_cents)})`} value={money(p.unit_price_cents)} /><Line label="Taxa Mlog" value={money(p.quote.fee_cents)} /><Line label="Total para a empresa" value={money(p.quote.total_cents)} strong /></dl>
        {company && <div className="flex flex-wrap gap-4"><ActionForm action={answerProposal} button="Aceitar proposta" className="hidden"><input type="hidden" name="proposal" value={p.id} /><input type="hidden" name="yes" value="true" /></ActionForm><ActionForm action={answerProposal} button="Não aceitar" tone="btn-line" className="hidden"><input type="hidden" name="proposal" value={p.id} /><input type="hidden" name="yes" value="false" /></ActionForm></div>}</li>)}</ul>
    </Card>
  );
}

async function Candidates({ id, company }: { id: string; company: boolean }) {
  const { data, error } = await (await createClient()).rpc("service_candidates", { p_service: id });
  if (error) throw error;
  const all = data as Candidate[];
  const list = (rows: Candidate[], button: string) => <ul className="divide-y divide-line">{rows.map((c) => (
    <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="flex min-w-0 items-center gap-3">{c.applied && <Avatar id={c.id} version={c.photo} name={c.name} className="size-14" />}<div className="min-w-0"><p className="text-lg font-semibold">{c.name}{c.favorite && <span className="ml-2 inline-block rounded-full bg-[#0c2a46] px-3 py-0.5 text-sm font-medium text-white">Favorito</span>}{c.onboarded && <span className="ml-2 inline-block rounded-full bg-[#d9efe6] px-3 py-0.5 text-sm font-medium text-[#0b6455]">Integração feita</span>}</p>{c.courses.length > 0 && <p className="mt-1 flex flex-wrap gap-1.5">{c.courses.map((x) => <span key={x} className="rounded-full bg-peach px-3 py-0.5 text-sm font-medium text-brand-dark">Curso: {courseTitle(x)}</span>)}</p>}<p className="text-muted">{[c.city, c.vehicle ?? (c.cnh && `CNH ${c.cnh}`), score(c)].filter(Boolean).join(" · ")}</p>{c.recent_days >= 10 && <p className="mt-2 rounded-2xl bg-amber-100 p-3 text-sm text-amber-950">{c.recent_days} dias na sua empresa nos últimos 30. Repetir muito a mesma pessoa pode ser entendido como vínculo de emprego. Considere revezar.</p>}</div></div>
      <div className="flex flex-wrap gap-3">{company && c.applied && <FavoriteButton id={c.id} name={c.name} on={c.favorite} />}<ActionForm action={chooseProfessional} button={button} className="hidden"><input type="hidden" name="id" value={id} /><input type="hidden" name="professional_id" value={c.id} /></ActionForm></div></li>))}</ul>;
  const applied = all.filter((c) => c.applied), others = all.filter((c) => !c.applied);
  return (
    <>
      <Card title="Candidatos" intro={applied.length ? "Ao escolher, o valor total é reservado do saldo. A pessoa ainda precisa aceitar." : "Ninguém se candidatou ainda. Você também pode convidar alguém da lista abaixo."}>{list(applied, "Escolher")}</Card>
      <Card title="Profissionais disponíveis" intro={others.length ? "Aprovados, da região e com a habilitação pedida. Até 50 nomes." : "Nenhum outro profissional aprovado atende a este serviço agora."}>{list(others, "Convidar")}</Card>
    </>
  );
}

async function Answer({ service: s, ops, contract }: { service: Detail; ops: boolean; contract: ServiceContract | null }) {
  const freight = s.kind === "freight";
  const db = await createClient(), chosen = freight ? (await db.from("services").select("vehicle_id").eq("id", s.id).maybeSingle()).data?.vehicle_id : null;
  const { data, error } = freight ? await db.from("vehicles").select("id, plate, vehicle_types!inner(name)").eq("owner_professional_id", s.professional_id!).eq("active", true).eq("vehicle_types.name", s.vehicle_type!) : { data: [], error: null };
  if (error) throw error;
  return (
    <Card title={ops ? "Responder pelo profissional" : "Você foi escolhido"} intro={ops ? "Use só depois de falar com a pessoa." : "Confira os detalhes abaixo antes de responder."}>
      {contract ? <section aria-label="Contrato do serviço" className="mb-5"><h3>Contrato deste serviço</h3><div tabIndex={0} role="region" aria-label="Texto do contrato do serviço" className="mt-2 max-h-96 overflow-y-auto rounded-2xl border border-line p-4"><ContractText body={contract.body} /></div><a href={`/exportar/contrato-servico/${s.id}`} className="mt-1 inline-flex min-h-11 items-center underline underline-offset-4">Baixar em PDF</a></section> : (s.distance_km || s.dress || s.dress_note) && <div className="mb-5"><TermList service={s as unknown as ServiceCard} /><p className="mt-3">Ao aceitar, você concorda com este combinado. Ficou em dúvida? Fale com a empresa ou com a Mlog antes.</p></div>}
      <div className="flex flex-wrap items-end gap-4">
        <ActionForm action={answerChoice} button="Aceitar serviço" className="grid gap-3"><input type="hidden" name="id" value={s.id} /><input type="hidden" name="yes" value="true" />{freight && <Select name="vehicle_id" label="Veículo que vai usar" defaultValue={chosen} options={data!.map((v) => ({ value: v.id, label: v.plate }))} />}{contract && <><input type="hidden" name="contract" value="1" /><label className="flex min-h-11 items-start gap-3"><input type="checkbox" name="agree" value="1" required className="mt-1 size-5 shrink-0 accent-brand-dark" />{ops ? "O profissional leu o contrato e pediu o registro do aceite." : "Li e aceito o contrato deste serviço."}</label></>}</ActionForm>
        <ActionForm action={answerChoice} button="Recusar serviço" className="hidden"><input type="hidden" name="id" value={s.id} /><input type="hidden" name="yes" value="false" /></ActionForm>
      </div>
    </Card>
  );
}
