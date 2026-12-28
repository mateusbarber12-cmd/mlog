import Link from "next/link";
import { signOut } from "@/app/(auth)/actions";
import { ActionForm } from "@/components/action-form";
import { ReadToEnd } from "@/components/read-to-end";
import { ContractText } from "@/components/contract-text";
import { Card, Input } from "@/components/fields";
import { contractNames, contractsOf, partyAddress, type PartyAddress } from "@/lib/contract-party";
import { whatsappLink } from "@/lib/brand";
import { cnpj, cpf, dateTime } from "@/lib/format";
import { acceptContract } from "@/lib/panel-actions";
import { createClient } from "@/lib/supabase/server";
import { loadContact, requireMember } from "../access";
import { TermsTabs } from "../terms-tabs";

export default async function Page({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const type = (await searchParams).tipo, { companyId, professionalId } = await requireMember(), db = await createClient();
  const [current, accepted, party, contact] = await Promise.all([
    db.from("contract_versions").select("id, audience, number, title, body, published_at").in("audience", companyId ? ["company"] : ["professional", "carrier"]).not("published_at", "is", null).order("number", { ascending: false }),
    db.from("contract_acceptances").select("id, version_id, signer_name, signer_role, accepted_at, body_hash, contract_versions(number, title)").eq(companyId ? "company_id" : "professional_id", (companyId ?? professionalId)!).order("accepted_at", { ascending: false }),
    companyId ? db.from("companies").select("name:legal_name, document:cnpj, status, street, street_number, district, city, state").eq("id", companyId).single() : db.from("professionals").select("name:full_name, document:business_cnpj, cpf, status, kinds, city, state").eq("id", professionalId!).single(), loadContact()]);
  for (const x of [current, accepted, party]) if (x.error) throw x.error;
  const c = party.data as { kinds?: string[]; name: string; document: string | null; cpf?: string; status: string } & PartyAddress, list = accepted.data as unknown as { id: string; version_id: string; signer_name: string; signer_role: string; accepted_at: string; body_hash: string; contract_versions: { number: number; title: string } }[];
  const versions = (companyId ? ["company"] as const : contractsOf(c.kinds ?? [])).map((a) => current.data!.find((x) => x.audience === a)).filter((x) => !!x), signed = (x: { id: string }) => list.some((a) => a.version_id === x.id);
  // Quem dirige o próprio carro e também faz diárias aceita os dois contratos, um de cada vez.
  const v = versions.find((x) => x.audience === type) ?? versions.find((x) => !signed(x)) ?? versions[0], left = versions.find((x) => x !== v && !signed(x));
  const mine = list.find((a) => a.version_id === v?.id);
  const canSign = !!v && !mine && (c.status === "approved" || (!companyId && c.status === "pending")), first = canSign && !companyId && !list.length;
  return (
    <>
      <h1 className={first ? "keep mb-4" : undefined}>{first ? "Antes de começar, leia o contrato" : "Contrato e privacidade"}</h1>
      <TermsTabs current="contrato" />
      {versions.length > 1 && <nav aria-label="Seus contratos" className="mt-4 flex flex-wrap gap-2">{versions.map((x) => <Link key={x.id} href={`?tipo=${x.audience}`} aria-current={x === v ? "page" : undefined} className="flex min-h-11 items-center rounded-full border border-line bg-white px-4 aria-[current=page]:border-brand aria-[current=page]:bg-peach aria-[current=page]:font-semibold">{contractNames[x.audience as keyof typeof contractNames]}{signed(x) ? "" : " (pendente)"}</Link>)}</nav>}
      {!v ? <p className="mt-4 bg-white p-8 text-muted">O contrato da Mlog ainda não foi publicado. Quando estiver pronto, você recebe um aviso para ler e aceitar aqui.</p> : <>
        <p className="mt-2 text-muted">{mine ? `Versão ${v.number}, aceita por ${mine.signer_name} em ${dateTime(mine.accepted_at)}.` : `Versão ${v.number}. Leia até o final e aceite para ${companyId ? "publicar serviços" : "usar o aplicativo e se candidatar"}.`}</p>
        <Card title={v.title} intro={`${companyId ? "Contratante" : "Profissional"}: ${c.name}, ${c.document ? `CNPJ ${cnpj(c.document)}` : `CPF ${cpf(c.cpf!)}`}${partyAddress(c)}`}>
          <ReadToEnd key={v.id + canSign} text={<ContractText body={v.body} />}>{canSign && <ActionForm action={acceptContract} button="Aceitar contrato" tone="btn-main" className="grid gap-4 sm:grid-cols-2"><input type="hidden" name="version" value={v.id} />
            {companyId && <><Input name="signer" label="Nome completo" required minLength={5} maxLength={120} defaultValue={contact.full_name} autoComplete="name" /><Input name="role" label="Função na empresa" required minLength={2} maxLength={60} defaultValue={contact.job_title ?? ""} /></>}
            <label className="flex min-h-11 items-start gap-3 sm:col-span-2"><input type="checkbox" name="agree" value="1" required className="mt-1 size-5 shrink-0 accent-brand-dark" />{companyId ? "Li o contrato, concordo com ele e tenho poderes para representar a empresa." : "Li o contrato e concordo com ele."}</label></ActionForm>}</ReadToEnd>
          <a href={`/conta/contrato/pdf?tipo=${v.audience}`} className="mt-3 inline-flex min-h-11 items-center underline underline-offset-4">Baixar em PDF</a>
        </Card>
        {canSign && <p className="mt-4 bg-white p-5 text-muted">{companyId ? "Quem aceita precisa poder assinar pela empresa. " : ""}Tem dúvida ou não concorda? <a href={whatsappLink("Olá! Tenho uma dúvida sobre o contrato da Mlog.")} target="_blank" rel="noopener noreferrer" className="underline">Fale com a Mlog</a> antes de aceitar.{first && <> Você também pode <Link href="/conta/excluir" className="underline">excluir sua conta</Link>.</>}</p>}
        {mine && left && <Link href={`?tipo=${left.audience}`} className="btn-main mt-5 max-sm:w-full">Ler o outro contrato</Link>}
        {mine && !left && !companyId && <Link href="/conta/inicio" className="btn-main mt-5 max-sm:w-full">Ir para o início</Link>}
        {!mine && !canSign && <p className="mt-4 bg-white p-6">O aceite abre quando o seu cadastro for aprovado. <Link href="/conta" className="underline">Ver cadastro</Link></p>}
      </>}
      {first && <form action={signOut} className="mt-2"><button className="min-h-11 w-full font-medium underline underline-offset-4">Sair da conta</button></form>}
      {list.length > 0 && <Card title="Aceites registrados"><ul className="divide-y divide-line">{list.map((a) => <li key={a.id} className="py-3"><p className="font-semibold">Versão {a.contract_versions.number}: {a.contract_versions.title}</p><p>{a.signer_name}{companyId && `, ${a.signer_role}`}, em {dateTime(a.accepted_at)}</p><p className="break-all text-sm text-muted">Código do texto: {a.body_hash}</p><a href={`/conta/contrato/pdf?aceite=${a.id}`} className="inline-flex min-h-11 items-center underline underline-offset-4">Baixar esta versão</a></li>)}</ul></Card>}
    </>
  );
}
