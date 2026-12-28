import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { ReadToEnd } from "@/components/read-to-end";
import { ContractText } from "@/components/contract-text";
import { Card, Input } from "@/components/fields";
import { partyAddress, type PartyAddress } from "@/lib/contract-party";
import { whatsappLink } from "@/lib/brand";
import { cnpj, cpf, dateTime } from "@/lib/format";
import { acceptContract } from "@/lib/panel-actions";
import { createClient } from "@/lib/supabase/server";
import { loadContact, requireMember } from "../access";
import { TermsTabs } from "../terms-tabs";

export default async function Page() {
  const { companyId, professionalId } = await requireMember(), db = await createClient();
  const [current, accepted, party, contact] = await Promise.all([
    db.from("contract_versions").select("id, number, title, body, published_at").eq("audience", companyId ? "company" : "professional").not("published_at", "is", null).order("number", { ascending: false }).limit(1).maybeSingle(),
    db.from("contract_acceptances").select("id, version_id, signer_name, signer_role, accepted_at, body_hash, contract_versions(number, title)").eq(companyId ? "company_id" : "professional_id", (companyId ?? professionalId)!).order("accepted_at", { ascending: false }),
    companyId ? db.from("companies").select("name:legal_name, document:cnpj, status, street, street_number, district, city, state").eq("id", companyId).single() : db.from("professionals").select("name:full_name, document:business_cnpj, cpf, status, city, state").eq("id", professionalId!).single(), loadContact()]);
  for (const x of [current, accepted, party]) if (x.error) throw x.error;
  const v = current.data, c = party.data as { name: string; document: string | null; cpf?: string; status: string } & PartyAddress, list = accepted.data as unknown as { id: string; version_id: string; signer_name: string; signer_role: string; accepted_at: string; body_hash: string; contract_versions: { number: number; title: string } }[];
  const mine = list.find((a) => a.version_id === v?.id);
  const canSign = !!v && !mine && (c.status === "approved" || (!companyId && c.status === "pending")), first = canSign && !companyId && !list.length;
  return (
    <>
      <h1>{first ? "Antes de começar, leia o contrato" : "Contrato e privacidade"}</h1>
      <TermsTabs current="contrato" />
      {!v ? <p className="mt-4 bg-white p-8 text-muted">O contrato da Mlog ainda não foi publicado. Quando estiver pronto, você recebe um aviso para ler e aceitar aqui.</p> : <>
        <p className="mt-2 text-muted">{mine ? `Versão ${v.number}, aceita por ${mine.signer_name} em ${dateTime(mine.accepted_at)}.` : `Versão ${v.number}. Leia até o final e aceite para ${companyId ? "publicar serviços" : "usar o aplicativo e se candidatar"}.`}</p>
        <Card title={v.title} intro={`${companyId ? "Contratante" : "Profissional"}: ${c.name}, ${c.document ? `CNPJ ${cnpj(c.document)}` : `CPF ${cpf(c.cpf!)}`}${partyAddress(c)}`}>
          <ReadToEnd key={v.id + canSign} text={<ContractText body={v.body} />}>{canSign && <ActionForm action={acceptContract} button="Aceitar contrato" tone="btn-main" className="grid gap-4 sm:grid-cols-2"><input type="hidden" name="version" value={v.id} />
            {companyId && <><Input name="signer" label="Nome completo" required minLength={5} maxLength={120} defaultValue={contact.full_name} autoComplete="name" /><Input name="role" label="Função na empresa" required minLength={2} maxLength={60} defaultValue={contact.job_title ?? ""} /></>}
            <label className="flex min-h-11 items-start gap-3 sm:col-span-2"><input type="checkbox" name="agree" value="1" required className="mt-1 size-5 shrink-0 accent-brand-dark" />{companyId ? "Li o contrato, concordo com ele e tenho poderes para representar a empresa." : "Li o contrato e concordo com ele."}</label></ActionForm>}</ReadToEnd>
          <a href="/conta/contrato/pdf" className="mt-3 inline-flex min-h-11 items-center underline underline-offset-4">Baixar em PDF</a>
        </Card>
        {canSign && <p className="mt-4 bg-white p-5 text-muted">{companyId ? "Quem aceita precisa poder assinar pela empresa. " : ""}Tem dúvida ou não concorda? <a href={whatsappLink("Olá! Tenho uma dúvida sobre o contrato da Mlog.")} target="_blank" rel="noopener noreferrer" className="underline">Fale com a Mlog</a> antes de aceitar.{first && <> Você também pode <Link href="/conta/excluir" className="underline">excluir sua conta</Link>.</>}</p>}
        {mine && !companyId && <Link href="/conta/inicio" className="btn-main mt-5 max-sm:w-full">Ir para o início</Link>}
        {!mine && !canSign && <p className="mt-4 bg-white p-6">O aceite abre quando o seu cadastro for aprovado. <Link href="/conta" className="underline">Ver cadastro</Link></p>}
      </>}
      {list.length > 0 && <Card title="Aceites registrados"><ul className="divide-y divide-line">{list.map((a) => <li key={a.id} className="py-3"><p className="font-semibold">Versão {a.contract_versions.number}: {a.contract_versions.title}</p><p>{a.signer_name}{companyId && `, ${a.signer_role}`}, em {dateTime(a.accepted_at)}</p><p className="break-all text-sm text-muted">Código do texto: {a.body_hash}</p><a href={`/conta/contrato/pdf?aceite=${a.id}`} className="inline-flex min-h-11 items-center underline underline-offset-4">Baixar esta versão</a></li>)}</ul></Card>}
    </>
  );
}
