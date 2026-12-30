// Blocos de cadastro usados na área do usuário e no painel da MLOG.
import { day, cnpj, cpf, money, phone } from "@/lib/format";
import { addVehicle, saveCompany, saveCarrier, saveProfessional, saveRegions, toggleVehicle } from "@/lib/registration-actions";
import { bodies } from "@/lib/available-vehicle";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "./action-form";
import { CityPicker } from "./city-picker";
import { Card, Input, Select, type FoldMode } from "./fields";
import { StepForm } from "./step-form";
import { UploadForm } from "./upload-form";

export type Status = "pending" | "approved" | "rejected" | "suspended";
export const statusLabels: Record<Status, string> = { pending: "Em análise", approved: "Aprovado", rejected: "Recusado", suspended: "Suspenso" };
const reviewLabels: Record<string, string> = { pending: "Em análise", approved: "Aprovado", rejected: "Recusado" };
export const kindLabels: Record<string, string> = { driver: "Motorista", carrier: "Transportador autônomo (TAC)", helper: "Ajudante de motorista", logistics: "Auxiliar de logística", general_services: "Auxiliar de serviços gerais" };
const kindHints: Record<string, string> = { driver: "Dirige o veículo da empresa", carrier: "Faz cargas com o próprio veículo", helper: "Acompanha as entregas", logistics: "Separa, confere, carrega e descarrega mercadoria", general_services: "Limpeza, organização e apoio" };
const tones: Record<string, string> = { pending: "bg-amber-100 text-amber-950", approved: "bg-green-100 text-green-950", rejected: "bg-red-100 text-red-950", suspended: "bg-red-100 text-red-950" };
export const Badge = ({ status, label }: { status: string; label?: string }) => <span className={`inline-block rounded px-2 py-0.5 text-sm font-semibold ${tones[status]}`}>{label ?? reviewLabels[status] ?? statusLabels[status as Status]}</span>;

export type Company = { id: string; legal_name: string; trade_name: string | null; cnpj: string; contact_name: string | null; phone: string | null; email: string | null; postal_code: string | null; street: string | null; street_number: string | null; address_extra: string | null; district: string | null; city: string | null; state: string | null; status: Status; review_note: string | null; credit_limit_cents: number };
export type Professional = { id: string; user_id: string | null; kinds: string[]; full_name: string; cpf: string; phone: string | null; email: string | null; city: string | null; state: string | null; business_cnpj: string | null; cnh_number: string | null; cnh_category: string | null; cnh_expires_on: string | null; rntrc: string | null; status: Status; review_note: string | null };

export function CompanyForm({ company: c, button }: { company?: Company; button: string }) {
  return (
    <ActionForm action={saveCompany} button={button}>
      <input type="hidden" name="id" value={c?.id ?? ""} />
      <Input name="legal_name" label="Razão social" required defaultValue={c?.legal_name} />
      <Input name="trade_name" label="Nome fantasia (opcional)" defaultValue={c?.trade_name ?? ""} />
      <Input name="cnpj" label="CNPJ" required maxLength={18} defaultValue={c && cnpj(c.cnpj)} />
      <Input name="contact_name" label="Responsável" required defaultValue={c?.contact_name ?? ""} />
      <Input name="phone" label="Telefone com DDD" type="tel" required defaultValue={c?.phone ? phone(c.phone) : ""} />
      <Input name="email" label="E-mail da empresa" type="email" required defaultValue={c?.email ?? ""} />
      <Input name="postal_code" label="CEP" inputMode="numeric" required maxLength={9} defaultValue={c?.postal_code ?? ""} />
      <Input name="street" label="Rua" required defaultValue={c?.street ?? ""} />
      <Input name="street_number" label="Número" required defaultValue={c?.street_number ?? ""} />
      <Input name="address_extra" label="Complemento (opcional)" defaultValue={c?.address_extra ?? ""} />
      <Input name="district" label="Bairro" required defaultValue={c?.district ?? ""} />
      <div className="grid grid-cols-[1fr_5rem] gap-3"><Input name="city" label="Cidade" required defaultValue={c?.city ?? ""} /><Input name="state" label="UF" required maxLength={2} defaultValue={c?.state ?? "BA"} /></div>
    </ActionForm>
  );
}

/** Oferece só as funções com modalidade ativa, mais as que a pessoa já tinha. */
async function KindOptions({ mine = [] }: { mine?: string[] }) {
  const { data, error } = await (await createClient()).from("service_modalities").select("worker_kind").eq("active", true);
  if (error) throw error;
  const offered = new Set<string>([...data.map((m) => m.worker_kind), ...mine]);
  return <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">{Object.entries(kindLabels).filter(([k]) => offered.has(k)).map(([k, label]) => <label key={k} className="flex min-h-11 items-center gap-3 rounded-2xl border border-line p-4 has-checked:border-brand-dark has-checked:bg-peach"><input type="checkbox" id={`kind-${k}`} name="kinds" value={k} aria-describedby={`kind-${k}-hint`} defaultChecked={mine.includes(k)} className="size-5 shrink-0 accent-brand-dark" /><span><span className="block font-medium">{label}</span><span id={`kind-${k}-hint`} className="block text-sm text-muted">{kindHints[k]}</span></span></label>)}</div>;
}
type Known = Partial<Professional>;
const PersonFields = ({ p }: { p?: Known }) => (
  <>
    <Input name="full_name" label="Nome completo" required autoComplete="name" defaultValue={p?.full_name} />
    <Input name="cpf" label="CPF" inputMode="numeric" required maxLength={14} defaultValue={p?.cpf && cpf(p.cpf)} />
    <Input name="business_cnpj" label="CNPJ ou MEI" maxLength={18} defaultValue={p?.business_cnpj ? cnpj(p.business_cnpj) : ""} hint="Necessário para aprovar e emitir nota fiscal." />
  </>
);
const ContactFields = ({ p }: { p?: Known }) => (
  <>
    <Input name="phone" label="Telefone com DDD" type="tel" required autoComplete="tel-national" defaultValue={p?.phone ? phone(p.phone) : ""} />
    <Input name="email" label="E-mail de contato" type="email" required autoComplete="email" defaultValue={p?.email ?? ""} />
    <div className="grid grid-cols-[1fr_5rem] gap-3"><Input name="city" label="Cidade onde mora" required defaultValue={p?.city ?? ""} /><Input name="state" label="UF" required maxLength={2} defaultValue={p?.state ?? "BA"} /></div>
  </>
);
const LicenseFields = ({ p, required, rntrcHint }: { p?: Known; required?: boolean; rntrcHint?: string }) => (
  <>
    <Input name="cnh_number" label="Número da CNH" inputMode="numeric" maxLength={11} required={required} defaultValue={p?.cnh_number ?? ""} />
    <Select name="cnh_category" label="Categoria" empty="Escolha" required={required} defaultValue={p?.cnh_category} options={cnhOptions} />
    <Input name="cnh_expires_on" label="Validade da CNH" type="date" required={required} defaultValue={p?.cnh_expires_on ?? ""} />
    <Input name="rntrc" label={rntrcHint ? "RNTRC" : "RNTRC (só para TAC)"} maxLength={40} hint={rntrcHint} defaultValue={p?.rntrc ?? ""} />
  </>
);

/** Edição em uma tela só, para quem já tem cadastro e para a equipe da MLOG. */
export function ProfessionalForm({ professional: p, button }: { professional?: Professional; button: string }) {
  return (
    <ActionForm action={saveProfessional} button={button} className="group grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <input type="hidden" name="id" value={p?.id ?? ""} />
      <fieldset className="sm:col-span-2 lg:col-span-3"><legend className="label">O que você faz? Marque todas as opções que valem</legend><KindOptions mine={p?.kinds} /></fieldset>
      <PersonFields p={p} /><ContactFields p={p} />
      <div className="hidden gap-4 group-has-[#kind-driver:checked]:grid group-has-[#kind-carrier:checked]:grid sm:col-span-2 sm:grid-cols-2 lg:col-span-3 lg:grid-cols-4"><LicenseFields p={p} /></div>
    </ActionForm>
  );
}

const stepGrid = "grid gap-4 sm:grid-cols-2";
/** Primeiro cadastro de motorista ou ajudante, uma etapa por tela. */
export function ProfessionalSteps({ known }: { known: Known }) {
  return <StepForm action={saveProfessional} button="Salvar e continuar" steps={[
    { title: "O que você faz?", intro: "Marque todas as opções que valem.", needKind: "Marque pelo menos uma opção.", content: <KindOptions /> },
    { title: "Seus dados", intro: "Preencha como está no seu documento.", content: <div className={stepGrid}><PersonFields p={known} /></div> },
    { title: "Contato e cidade", intro: "A MLOG usa para falar com você. A empresa só vê seu telefone depois que você aceita um serviço.", content: <div className={stepGrid}><ContactFields p={known} /></div> },
    { title: "Sua CNH", kinds: ["driver", "carrier"], content: <div className={stepGrid}><LicenseFields required /></div> },
  ]} />;
}

/** Primeiro cadastro do TAC: a pessoa, a CNH e o veículo, uma etapa por tela. */
export async function CarrierSteps({ known }: { known: Known }) {
  const { data, error } = await (await createClient()).from("vehicle_types").select("id, name").eq("active", true).order("id");
  if (error) throw error;
  return <StepForm action={saveCarrier} button="Agregar meu veículo" steps={[
    { title: "Condutor", intro: "Você, que vai dirigir o veículo. Preencha como está no seu documento.", content: <><input type="hidden" name="kinds" value="carrier" /><div className={stepGrid}><PersonFields p={known} /></div></> },
    { title: "Contato e cidade", intro: "A MLOG usa para falar com você.", content: <div className={stepGrid}><ContactFields p={known} /></div> },
    { title: "CNH e RNTRC", content: <div className={stepGrid}><LicenseFields required rntrcHint="Registro de transportador na ANTT. Dá para salvar e informar depois." /></div> },
    { title: "Seu veículo", content: <><div className={stepGrid}><VehicleFields types={data} /></div><label className="mt-5 flex min-h-11 items-center gap-3"><input type="checkbox" name="kinds" value="driver" className="size-5 shrink-0 accent-brand-dark" />Também quero dirigir veículos de empresas</label></> },
  ]} />;
}
const cnhOptions = ["A", "B", "C", "D", "E", "AB", "AC", "AD", "AE"].map((v) => ({ value: v, label: v }));
const VehicleFields = ({ types }: { types: { id: number; name: string }[] }) => <>
  <Input name="plate" label="Placa" required maxLength={8} />
  <Select name="vehicle_type_id" label="Tipo" empty="Escolha" required options={types.map((t) => ({ value: t.id, label: t.name }))} />
  <Input name="capacity" label="Capacidade (kg)" inputMode="numeric" required />
  <Select name="body" label="Carroceria (opcional)" empty="Não informar" options={bodies.map((b) => ({ value: b, label: b }))} />
</>;
export const drives = (kinds: string[]) => kinds.includes("driver") || kinds.includes("carrier");

export function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">{items.map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="break-words font-medium">{v || v === 0 ? v : "Não informado"}</dd></div>)}</dl>;
}
export const companyFacts = (c: Company): [string, React.ReactNode][] => [
  ["Razão social", c.legal_name], ["CNPJ", cnpj(c.cnpj)], ["Responsável", c.contact_name], ["Telefone", c.phone && phone(c.phone)], ["E-mail", c.email],
  ["Endereço", [c.street && `${c.street}, ${c.street_number}`, c.address_extra, c.district, c.city && `${c.city}/${c.state}`, c.postal_code].filter(Boolean).join(", ")], ["Limite pós-pago", money(c.credit_limit_cents)],
];
export const professionalFacts = (p: Professional): [string, React.ReactNode][] => [
  ["Atuação", p.kinds.map((k) => kindLabels[k]).join(", ")], ["CPF", cpf(p.cpf)], ["CNPJ ou MEI", p.business_cnpj && cnpj(p.business_cnpj)], ["Telefone", p.phone && phone(p.phone)], ["E-mail", p.email], ["Cidade", p.city && `${p.city}/${p.state}`],
  ...(drives(p.kinds) ? ([["CNH", p.cnh_number && `${p.cnh_number}, categoria ${p.cnh_category}`], ["Validade da CNH", p.cnh_expires_on && day(p.cnh_expires_on)], ["RNTRC", p.rntrc]] as [string, React.ReactNode][]) : []),
];

type Review = (props: { id: string }) => React.ReactNode;
type Doc = { id: string; status: string; review_note: string | null; created_at: string; expires_on?: string | null };
function DocLine({ doc, Review }: { doc: Doc; Review?: Review }) {
  return (
    <div className="mt-2">
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1"><Badge status={doc.status} /><a href={`/documentos/${doc.id}`} target="_blank" className="inline-flex min-h-11 items-center underline">Abrir arquivo</a>
        <span className="text-sm text-muted">Enviado em {day(doc.created_at)}{doc.expires_on ? `, válido até ${day(doc.expires_on)}` : ""}</span></p>
      {doc.review_note && doc.status === "rejected" && <p>Motivo: {doc.review_note}</p>}
      {Review && doc.status === "pending" && <Review id={doc.id} />}
    </div>
  );
}

/** O que enviar em cada documento, quando o nome não basta. */
const documentHints: Record<string, string> = {
  "Currículo": "PDF ou foto legível. Conte onde trabalhou, os veículos que já dirigiu e os cursos. Sem experiência? Envie com seus dados e estudos.",
  "Carteira de Trabalho Digital": "Baixe o PDF no aplicativo Carteira de Trabalho Digital, do governo. Serve só para conferir sua experiência: na Mlog você trabalha como autônomo.",
};

export async function Documents({ professional: p, Review, fold }: { professional: Professional; Review?: Review; fold?: FoldMode }) {
  const db = await createClient();
  const [types, docs] = await Promise.all([
    db.from("document_types").select("*").eq("active", true).overlaps("kinds", p.kinds).order("id"),
    db.from("professional_documents").select("*").eq("professional_id", p.id).order("created_at", { ascending: false }),
  ]);
  for (const x of [types, docs]) if (x.error) throw x.error;
  return (
    <Card fold={fold} id="documentos" title="Documentos" intro="Vale o arquivo mais recente de cada tipo.">
      <ul className="divide-y divide-line">
        {types.data!.map((t) => {
          const [last, ...old] = docs.data!.filter((d) => d.document_type_id === t.id);
          return (
            <li key={t.id} className="py-4">
              <h3 className="text-lg">{t.name}{!t.required && <span className="font-sans text-base font-normal text-muted"> (opcional)</span>}</h3>
              {documentHints[t.name] && <p className="mt-1 text-sm text-muted">{documentHints[t.name]}</p>}
              {last && <DocLine doc={last} Review={Review} />}
              <details className="mt-1" open={!last && t.required && !Review}><summary className="flex min-h-11 cursor-pointer items-center underline">{last ? "Enviar outro arquivo" : "Enviar arquivo"}</summary>
                <UploadForm id={`doc-${t.id}`} target={{ professionalId: p.id }} typeId={t.id} hasExpiry={t.has_expiry} label={t.name} /></details>
              {old.length > 0 && <details><summary className="flex min-h-11 cursor-pointer items-center underline">Envios anteriores ({old.length})</summary>{old.map((d) => <DocLine key={d.id} doc={d} />)}</details>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export async function Vehicles({ professionalId, companyId, Review, fold }: { professionalId?: string; companyId?: string; Review?: Review; fold?: FoldMode }) {
  const db = await createClient();
  const [list, types] = await Promise.all([
    db.from("vehicles").select("*, vehicle_types(name), vehicle_documents(id, status, review_note, created_at)").eq(companyId ? "owner_company_id" : "owner_professional_id", (companyId ?? professionalId)!)
      .order("created_at").order("created_at", { referencedTable: "vehicle_documents", ascending: false }),
    db.from("vehicle_types").select("id, name").eq("active", true).order("id"),
  ]);
  const owner = professionalId ? await db.from("professionals").select("rntrc").eq("id", professionalId).single() : null;
  for (const x of [list, types, owner]) if (x?.error) throw x.error;
  const missing = (v: { active: boolean; vehicle_documents: { status: string }[] }) => [!v.vehicle_documents.some((d) => d.status === "approved") && (v.vehicle_documents[0]?.status === "pending" ? "a MLOG aprovar o CRLV" : "enviar o CRLV"), !owner?.data?.rntrc && "informar o RNTRC", !v.active && "ativar o veículo"].filter(Boolean);
  const ready = (v: Parameters<typeof missing>[0]) => missing(v).length === 0;
  return (
    <Card fold={fold} id="veiculos" title={companyId ? "Veículos" : list.data!.length ? "Meu veículo (TAC)" : "Agregue seu veículo"} intro={companyId ? "Frota que os motoristas vão conduzir." : "Tem moto, bongo, van ou caminhão? Cadastre e receba cargas como transportador autônomo (TAC). Sem exclusividade: você escolhe as cargas."}>
      <ul className="divide-y divide-line">
        {list.data!.map((v) => (
          <li key={v.id} className="py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h3 className="text-lg">{v.plate}</h3><p>{v.vehicle_types?.name}, {v.body && `carroceria ${v.body.toLowerCase()}, `}{v.capacity_kg.toLocaleString("pt-BR")} kg{v.active ? "" : " (inativo)"}</p></div>
              <ActionForm action={toggleVehicle} button={v.active ? "Desativar" : "Ativar"} className="hidden"><input type="hidden" name="id" value={v.id} /><input type="hidden" name="active" value={String(!v.active)} /></ActionForm>
            </div>
            {professionalId && <p className={ready(v) ? "text-[#0b6455]" : "text-muted"}>{ready(v) ? "Pronto para receber cargas." : `Para receber cargas, falta: ${missing(v).join(", ")}.`}</p>}
            {v.vehicle_documents[0] && <DocLine doc={v.vehicle_documents[0]} Review={Review} />}
            <details><summary className="flex min-h-11 cursor-pointer items-center underline">{v.vehicle_documents[0] ? "Enviar outro CRLV" : "Enviar CRLV"}</summary><UploadForm id={`crlv-${v.id}`} target={{ vehicleId: v.id }} label="CRLV" /></details>
          </li>
        ))}
      </ul>
      <details className="mt-2" ><summary className="flex min-h-11 cursor-pointer items-center font-semibold underline">Adicionar veículo</summary>
        <div className="mt-2"><ActionForm action={addVehicle} button="Cadastrar veículo" resetOnOk>
          <input type="hidden" name="professional_id" value={professionalId ?? ""} /><input type="hidden" name="company_id" value={companyId ?? ""} />
          <VehicleFields types={types.data!} />
          {professionalId && !owner?.data?.rntrc && <Input name="rntrc" label="RNTRC" maxLength={40} required hint="Registro de transportador na ANTT." />}
        </ActionForm></div>
      </details>
    </Card>
  );
}

export async function Regions({ professionalId, fold }: { professionalId: string; fold?: FoldMode }) {
  const db = await createClient();
  const [all, mine] = await Promise.all([db.from("regions").select("id, city, state").eq("active", true).order("city"), db.from("professional_regions").select("region_id").eq("professional_id", professionalId)]);
  for (const x of [all, mine]) if (x.error) throw x.error;
  const chosen = new Set(mine.data!.map((r) => r.region_id));
  return (
    <Card fold={fold} id="cidades" title="Cidades de atendimento" intro="As ofertas destas cidades aparecem para o profissional.">
      <ActionForm action={saveRegions} button="Salvar cidades" className="">
        <input type="hidden" name="id" value={professionalId} />
        <CityPicker cities={all.data!.map((r) => ({ id: r.id, name: `${r.city}/${r.state}` }))} initial={[...chosen]} />
      </ActionForm>
    </Card>
  );
}

export async function pendingItems(id: string) {
  const { data, error } = await (await createClient()).rpc("professional_pending", { p_id: id });
  if (error) throw error;
  return data as string[];
}
