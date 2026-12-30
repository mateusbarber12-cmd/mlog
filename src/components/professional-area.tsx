import { ActionForm } from "@/components/action-form";
import { Card, Input, Select } from "@/components/fields";
import { Badge, drives, Documents, Facts, pendingItems, professionalFacts, ProfessionalForm, Regions, Vehicles, statusLabels, type Professional, type Status } from "@/components/registration";
import { APP_NAME } from "@/lib/brand";
import { savePaymentAccount } from "@/lib/registration-actions";
import { createClient } from "@/lib/supabase/server";

export function Header({ name, status, note, texts }: { name: string; status: Status; note: string | null; texts: Record<Status, string> }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-3"><h1 className="text-3xl">{name}</h1><Badge status={status} label={statusLabels[status]} /></div>
      <p className="mt-2 text-lg">{texts[status]}</p>
      {note && (status === "rejected" || status === "suspended") && <p className="mt-2 text-lg">Motivo: {note}</p>}
    </>
  );
}

/** Dados, documentos, cidades, conta e veículos do profissional. */
export async function ProfessionalArea({ id }: { id: string }) {
  const db = await createClient();
  const [pro, account, pending] = await Promise.all([db.from("professionals").select("*").eq("id", id).single(), db.from("payment_accounts").select("holder_name, masked").eq("professional_id", id).eq("active", true).maybeSingle(), pendingItems(id)]);
  for (const x of [pro, account]) if (x.error) throw x.error;
  const p = pro.data as Professional, editable = p.status === "pending" || p.status === "rejected";
  // Aprovado, a pessoa só vem aqui mudar algo: as seções começam fechadas.
  const fold = p.status === "approved" ? "closed" as const : "open" as const;
  return (
    <>
      <Header name={p.full_name} status={p.status} note={p.review_note} texts={{
        pending: pending.length ? "Resolva os itens abaixo para concluir a análise." : "Está tudo enviado e conferido. Falta a aprovação final da MLOG.", approved: "Seu cadastro está aprovado. Veja as ofertas da sua região.",
        rejected: "Corrija os dados e salve para uma nova análise.", suspended: "Fale com a MLOG para regularizar." }} />
      {pending.length > 0 && <Card fold={fold} title={fold === "closed" ? `O que falta (${pending.length})` : "O que falta"}><ul className="list-disc space-y-1 pl-5">{pending.map((x) => <li key={x}>{x}</li>)}</ul></Card>}
      <Card fold={fold} id="dados" title="Seus dados" intro={editable ? undefined : "Para alterar, fale com a MLOG."}>{editable ? <ProfessionalForm key={p.status} professional={p} button={p.status === "rejected" ? "Salvar e reenviar" : "Salvar dados"} /> : <Facts items={professionalFacts(p)} />}</Card>
      <Documents professional={p} fold={fold} />
      <Regions professionalId={id} fold={fold} />
      <Card fold={fold} id="conta" title="Conta para recebimento" intro="Os dados ficam cifrados. Só o financeiro da MLOG pode abrir.">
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
      {drives(p.kinds) && <Vehicles professionalId={id} fold={fold} />}
      <Card fold="closed" title={`${APP_NAME} na tela do celular`} intro="Abra o aplicativo com um toque, sem digitar o endereço.">
        <dl className="grid gap-4 sm:grid-cols-2"><div><dt className="font-semibold">Android, no Chrome</dt><dd>Toque nos três pontos e em Adicionar à tela inicial.</dd></div><div><dt className="font-semibold">iPhone, no Safari</dt><dd>Toque em Compartilhar e em Adicionar à Tela de Início.</dd></div></dl>
      </Card>
    </>
  );
}
