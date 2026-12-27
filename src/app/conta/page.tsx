import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Card, Input, Select } from "@/components/fields";
import { Badge, CarrierForm, drives, companyFacts, CompanyForm, Documents, Facts, pendingItems, professionalFacts, ProfessionalForm, Regions, Vehicles, statusLabels, type Company, type Professional, type Status } from "@/components/registration";
import { getAccount } from "@/lib/auth";
import { APP_NAME } from "@/lib/brand";
import { savePaymentAccount } from "@/lib/registration-actions";
import { createClient } from "@/lib/supabase/server";

export default async function Page({ searchParams }: { searchParams: Promise<{ perfil?: string }> }) {
  const account = await getAccount();
  if (!account) redirect("/login");
  if (!account.active) return <><h1 className="text-4xl">Acesso suspenso</h1><p className="mt-4 text-lg">Fale com a MLOG para saber mais.</p><DeleteLink /></>;
  if (account.roles.length) redirect("/admin");
  if (account.companyId) return <><CompanyArea id={account.companyId} /><DeleteLink /></>;
  if (account.professionalId) return <><ProfessionalArea id={account.professionalId} /><DeleteLink /></>;
  const kind = (await searchParams).perfil ?? account.wants;
  return (
    <>
      <h1 className="text-3xl">Complete seu cadastro</h1>
      <nav aria-label="Tipo de cadastro" className="mt-5 flex flex-wrap gap-1">
        {[["transportador", "Transportador (TAC)"], ["profissional", "Motorista ou ajudante"], ["empresa", "Empresa"]].map(([v, label]) => <Link key={v} href={`?perfil=${v}`} aria-current={kind === v ? "page" : undefined} className="flex min-h-11 items-center rounded-md px-4 font-medium aria-[current=page]:bg-ink aria-[current=page]:text-white">{label}</Link>)}
      </nav>
      {kind === "empresa" ? <Card title="Dados da empresa"><CompanyForm button="Enviar para análise" /></Card>
        : kind === "transportador" ? <Card title="Agregue seu veículo" intro="Cadastro de transportador autônomo de cargas (TAC). Sem exclusividade: você escolhe as cargas. Depois de salvar, você envia os documentos."><CarrierForm /></Card>
        : kind === "profissional" ? <Card title="Seus dados" intro="Depois de salvar, você envia os documentos."><ProfessionalForm button="Salvar e continuar" /></Card>
        : <p className="mt-4 bg-white p-6">Escolha o tipo de cadastro para começar.</p>}
      <DeleteLink />
    </>
  );
}

const DeleteLink = () => <p className="mt-8"><Link href="/conta/excluir" className="inline-flex min-h-11 items-center text-muted underline underline-offset-4">Excluir minha conta</Link></p>;

function Header({ name, status, note, texts }: { name: string; status: Status; note: string | null; texts: Record<Status, string> }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-3"><h1 className="text-3xl">{name}</h1><Badge status={status} label={statusLabels[status]} /></div>
      <p className="mt-2 text-lg">{texts[status]}</p>
      {note && (status === "rejected" || status === "suspended") && <p className="mt-2 text-lg">Motivo: {note}</p>}
    </>
  );
}

async function CompanyArea({ id }: { id: string }) {
  const { data, error } = await (await createClient()).from("companies").select("*").eq("id", id).single();
  if (error) throw error;
  const c = data as Company, editable = c.status === "pending" || c.status === "rejected";
  return (
    <>
      <Header name={c.trade_name || c.legal_name} status={c.status} note={c.review_note} texts={{
        pending: "A MLOG está analisando seu cadastro.", approved: "Seu cadastro está aprovado. Você já pode publicar serviços.",
        rejected: "Corrija os dados e salve para uma nova análise.", suspended: "Fale com a MLOG para regularizar." }} />
      <Card title="Dados da empresa" intro={editable ? undefined : "Para alterar, fale com a MLOG."}>{editable ? <CompanyForm key={c.status} company={c} button={c.status === "rejected" ? "Salvar e reenviar" : "Salvar dados"} /> : <Facts items={companyFacts(c)} />}</Card>
      <Vehicles companyId={id} />
    </>
  );
}

async function ProfessionalArea({ id }: { id: string }) {
  const db = await createClient();
  const [pro, account, pending] = await Promise.all([db.from("professionals").select("*").eq("id", id).single(), db.from("payment_accounts").select("holder_name, masked").eq("professional_id", id).eq("active", true).maybeSingle(), pendingItems(id)]);
  for (const x of [pro, account]) if (x.error) throw x.error;
  const p = pro.data as Professional, editable = p.status === "pending" || p.status === "rejected";
  return (
    <>
      <Header name={p.full_name} status={p.status} note={p.review_note} texts={{
        pending: pending.length ? "Resolva os itens abaixo para concluir a análise." : "Está tudo enviado e conferido. Falta a aprovação final da MLOG.", approved: "Seu cadastro está aprovado. Veja as ofertas da sua região.",
        rejected: "Corrija os dados e salve para uma nova análise.", suspended: "Fale com a MLOG para regularizar." }} />
      {pending.length > 0 && <Card title="O que falta"><ul className="list-disc space-y-1 pl-5">{pending.map((x) => <li key={x}>{x}</li>)}</ul></Card>}
      <Card title="Seus dados" intro={editable ? undefined : "Para alterar, fale com a MLOG."}>{editable ? <ProfessionalForm key={p.status} professional={p} button={p.status === "rejected" ? "Salvar e reenviar" : "Salvar dados"} /> : <Facts items={professionalFacts(p)} />}</Card>
      <Documents professional={p} />
      <Regions professionalId={id} />
      <Card id="conta" title="Conta para recebimento" intro="Os dados ficam cifrados. Só o financeiro da MLOG pode abrir.">
        {account.data && <p className="mb-4">Conta atual: <strong>{account.data.holder_name}</strong>, Pix {account.data.masked}</p>}
        <details open={!account.data}><summary className="flex min-h-11 cursor-pointer items-center underline">{account.data ? "Trocar conta" : "Informar conta"}</summary>
          <div className="mt-2"><ActionForm action={savePaymentAccount} button="Salvar conta" resetOnOk>
            <Input name="holder" label="Nome do titular" required maxLength={120} />
            <Select name="relation" label="O titular é" options={[{ value: "self", label: "Eu" }, { value: "spouse", label: "Cônjuge" }, { value: "partner", label: "Companheiro(a)" }, { value: "relative", label: "Parente até 2º grau" }]} />
            <Input name="document" label="CPF ou CNPJ do titular" required maxLength={18} />
            <Select name="pix_type" label="Tipo da chave Pix" options={[{ value: "cpf", label: "CPF" }, { value: "cnpj", label: "CNPJ" }, { value: "phone", label: "Telefone" }, { value: "email", label: "E-mail" }, { value: "random", label: "Aleatória" }]} />
            <Input name="pix_key" label="Chave Pix" required maxLength={120} autoComplete="off" />
          </ActionForm></div>
        </details>
      </Card>
      {drives(p.kinds) && <Vehicles professionalId={id} />}
      <Card title="Contrato com a Mlog" intro="Leia o contrato, aceite e baixe em PDF."><Link href="/conta/contrato" className="inline-flex min-h-11 items-center font-medium text-brand-dark underline underline-offset-4">Abrir contrato</Link></Card>
      <Card title={`${APP_NAME} na tela do celular`} intro="Abra o aplicativo com um toque, sem digitar o endereço.">
        <dl className="grid gap-4 sm:grid-cols-2"><div><dt className="font-semibold">Android, no Chrome</dt><dd>Toque nos três pontos e em Adicionar à tela inicial.</dd></div><div><dt className="font-semibold">iPhone, no Safari</dt><dd>Toque em Compartilhar e em Adicionar à Tela de Início.</dd></div></dl>
      </Card>
    </>
  );
}
