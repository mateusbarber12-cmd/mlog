import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { ContractText } from "@/components/contract-text";
import { Card, Input } from "@/components/fields";
import { draftBody, draftTitle } from "@/lib/contract-draft";
import { dateTime } from "@/lib/format";
import { publishContract, saveContractDraft } from "@/lib/panel-actions";
import { createClient } from "@/lib/supabase/server";

type Version = { id: string; number: number | null; title: string; body: string; published_at: string | null };
export default async function Page() {
  const db = await createClient();
  const [versions, accepts] = await Promise.all([db.from("contract_versions").select("*").order("number", { ascending: false, nullsFirst: true }), db.from("contract_acceptances").select("id, version_id, company_id, company_name, signer_name, signer_role, accepted_at").order("accepted_at", { ascending: false }).limit(200)]);
  for (const x of [versions, accepts]) if (x.error) throw x.error;
  const all = versions.data as Version[], draft = all.find((v) => !v.published_at), live = all.find((v) => v.published_at), text = draft ?? live ?? { title: draftTitle, body: draftBody };
  const blanks = draft ? [...new Set(`${draft.title}\n${draft.body}`.match(/\[[^\]\n]*\]?/g) ?? [])] : [];
  return (
    <>
      <Card title="Contrato das empresas" intro={live ? `Versão ${live.number} publicada em ${dateTime(live.published_at!)}. As empresas precisam aceitar para publicar serviços.` : "Nenhuma versão publicada. Enquanto isso, as empresas publicam serviços sem contrato."}>
        <p className="mb-4 border-l-4 border-brand bg-peach p-4">{live ? "Mudanças criam uma nova versão, e todas as empresas precisam aceitar de novo." : "O texto abaixo é uma minuta inicial. Peça a revisão do seu advogado e preencha os campos entre colchetes antes de publicar."}</p>
        <ActionForm key={text.body.length + text.title} action={saveContractDraft} button="Salvar rascunho" className="grid gap-4">
          <Input name="title" label="Título" required minLength={5} maxLength={150} defaultValue={text.title} />
          <div><label className="label" htmlFor="body">Texto do contrato</label><textarea id="body" name="body" required rows={22} maxLength={60000} defaultValue={text.body} className="field font-mono text-sm!" aria-describedby="body-dica" /><p id="body-dica" className="mt-1 text-sm text-muted">Títulos: número, ponto e letras maiúsculas, como “1. QUEM SÃO AS PARTES”.</p></div>
        </ActionForm>
      </Card>
      {draft && <Card title="Publicar o rascunho">
        {blanks.length > 0 ? <p>Falta preencher: <strong>{blanks.join(", ")}</strong>.</p> : <ActionForm action={publishContract} button="Publicar contrato" className="grid"><label className="flex min-h-11 items-start gap-3"><input type="checkbox" name="sure" value="1" required className="mt-1 size-5 shrink-0 accent-brand-dark" />Um advogado revisou este texto. Sei que as empresas serão avisadas e que o texto publicado não pode ser alterado.</label></ActionForm>}
        <details className="mt-3"><summary className="flex min-h-11 cursor-pointer items-center underline">Ver como a empresa vai ler</summary><div className="mt-2 border border-line p-5"><ContractText body={draft.body} /></div></details></Card>}
      <Card title="Aceites" intro={accepts.data!.length ? undefined : "Os aceites das empresas aparecem aqui."}><ul className="divide-y divide-line">{accepts.data!.map((a) => <li key={a.id} className="py-3"><Link className="font-semibold underline" href={`/admin/empresas/${a.company_id}`}>{a.company_name}</Link><p>Versão {all.find((v) => v.id === a.version_id)?.number}, por {a.signer_name}, {a.signer_role}, em {dateTime(a.accepted_at)}</p></li>)}</ul></Card>
    </>
  );
}
