import { Check, Clock } from "lucide-react";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { ContractText } from "@/components/contract-text";
import { Card, Input } from "@/components/fields";
import { drafts, type Audience } from "@/lib/contract-draft";
import { cnpj, dateTime } from "@/lib/format";
import { publishContracts, saveContractDraft, saveContractSettings } from "@/lib/panel-actions";
import { createClient } from "@/lib/supabase/server";

type Version = { id: string; audience: Audience; number: number | null; title: string; body: string; template: string | null; published_at: string | null };
const names: Record<Audience, string> = { company: "Empresas", professional: "Motoristas e ajudantes", carrier: "Agregados com veículo" }, tabs: Record<string, Audience> = { profissionais: "professional", agregados: "carrier" }, order = ["company", "professional", "carrier"] as const;
export default async function Page({ searchParams }: { searchParams: Promise<{ para?: string }> }) {
  const audience: Audience = tabs[(await searchParams).para ?? ""] ?? "company", pro = audience !== "company";
  const db = await createClient();
  const [versions, settings, accepts] = await Promise.all([db.from("contract_versions").select("*").order("number", { ascending: false, nullsFirst: true }), db.from("contract_settings").select("*").maybeSingle(), db.from("contract_acceptances").select("id, version_id, company_id, professional_id, party_name, signer_name, signer_role, accepted_at").not(pro ? "professional_id" : "company_id", "is", null).order("accepted_at", { ascending: false }).limit(200)]);
  for (const x of [versions, settings, accepts]) if (x.error) throw x.error;
  const all = versions.data as Version[], s = settings.data;
  const of = (a: Audience) => ({ draft: all.find((v) => v.audience === a && !v.published_at), live: all.find((v) => v.audience === a && v.published_at) });
  const { draft, live } = of(audience), text = draft ?? (live ? { title: live.title, body: live.template ?? live.body } : drafts[audience]);
  const fill = async (t: string) => { const { data, error } = await db.rpc("contract_preview", { p_text: t }); if (error) throw error; return data as string; };
  const states = await Promise.all(order.map(async (a) => { const v = of(a); return { a, ...v, blanks: v.draft ? [...new Set((await fill(`${v.draft.title}\n${v.draft.body}`)).match(/\[[^\]\n]*\]?/g) ?? [])] : [] }; }));
  const preview = draft ? await fill(draft.body) : (live?.body ?? await fill(text.body)), waiting = states.some((x) => x.draft), blanks = states.flatMap((x) => x.blanks);
  const rows = accepts.data!.filter((a) => all.find((v) => v.id === a.version_id)?.audience === audience);
  return (
    <>
      <Card title="1. Dados da Mlog" intro="Preencha uma vez. O sistema coloca estes dados nos três contratos.">
        <ActionForm key={s?.updated_at ?? "novo"} action={saveContractSettings} button={s ? "Salvar mudanças" : "Preencher os contratos"} className="grid gap-4 sm:grid-cols-6">
          <div className="sm:col-span-4"><Input name="legal_name" label="Razão social" required minLength={3} maxLength={150} defaultValue={s?.legal_name} /></div>
          <div className="sm:col-span-2"><Input name="cnpj" label="CNPJ" required maxLength={18} defaultValue={s ? cnpj(s.cnpj) : undefined} /></div>
          <div className="sm:col-span-4"><Input name="address" label="Endereço completo" required minLength={10} maxLength={250} defaultValue={s?.address} hint="Rua, número, bairro, cidade, estado e CEP." /></div>
          <div className="sm:col-span-2"><Input name="city" label="Cidade do foro" required maxLength={80} defaultValue={s?.city} hint="Onde uma disputa seria julgada, na Bahia." /></div>
          <div className="sm:col-span-2"><Input name="refund_days" type="number" min={1} max={30} label="Reembolso à empresa (dias úteis)" required defaultValue={s?.refund_days ?? 5} /></div>
          <div className="sm:col-span-2"><Input name="payout_days" type="number" min={1} max={30} label="Repasse ao profissional (dias úteis)" required defaultValue={s?.payout_days ?? 2} /></div>
          <div className="sm:col-span-2"><Input name="contact_months" type="number" min={1} max={24} label="Contato só pela plataforma (meses)" required defaultValue={s?.contact_months ?? 6} /></div>
        </ActionForm>
        {!s && <p className="mt-3 text-sm text-muted">Os prazos são sugestões. Confirme com o advogado.</p>}
      </Card>
      <Card title="2. Publicar" intro="Depois de publicado, cada empresa e profissional aprovado recebe o contrato, com os próprios dados, para aceitar no sistema.">
        <ul className="grid gap-3 sm:grid-cols-3">{states.map((x) => <li key={x.a} className="flex gap-3 rounded-2xl border border-[#dfe2e4] p-4">{x.live && !x.draft ? <Check aria-hidden className="shrink-0 text-[#0b6455]" /> : <Clock aria-hidden className="shrink-0 text-brand-dark" />}<div><p className="font-semibold">{names[x.a]}</p><p className="text-muted">{x.live ? `Versão ${x.live.number}, em uso desde ${dateTime(x.live.published_at!)}` : "Ainda não publicado"}</p>{x.draft && <p>{x.blanks.length ? `Falta preencher: ${x.blanks.join(", ")}` : x.live ? "Nova versão pronta para publicar" : "Pronto para publicar"}</p>}</div></li>)}</ul>
        {waiting && !blanks.length && <div className="mt-5"><ActionForm action={publishContracts} button={states.every((x) => x.draft) ? "Publicar os três contratos" : "Publicar contrato"} tone="btn-main" className="grid"><label className="flex min-h-11 items-start gap-3"><input type="checkbox" name="sure" value="1" required className="mt-1 size-5 shrink-0 accent-brand-dark" />Um advogado revisou os textos. Sei que quem já tem cadastro aprovado será avisado, precisará aceitar para continuar, e que o texto publicado não muda.</label></ActionForm></div>}
        {!waiting && !states.every((x) => x.live) && <p className="mt-4">Preencha os dados da Mlog para preparar os contratos.</p>}
      </Card>
      <Card title="3. Ler e ajustar o texto">
        <nav aria-label="Contrato para" className="flex flex-wrap gap-2">{order.map((a) => <Link key={a} href={`/admin/configuracoes/contrato${a === "company" ? "" : `?para=${a === "carrier" ? "agregados" : "profissionais"}`}`} scroll={false} aria-current={a === audience ? "page" : undefined} className="flex min-h-11 items-center rounded-full border border-line px-4 aria-[current=page]:border-brand aria-[current=page]:bg-peach aria-[current=page]:font-semibold">{names[a]}</Link>)}</nav>
        <h3 className="mt-5">{text.title}</h3>
        <div tabIndex={0} role="region" aria-label="Texto do contrato" className="mt-3 max-h-[60dvh] overflow-y-auto rounded-2xl border border-[#dfe2e4] p-5 sm:p-7"><ContractText body={preview} /></div>
        <details className="mt-3"><summary className="flex min-h-11 cursor-pointer items-center underline underline-offset-4">Editar o texto, com as mudanças do advogado</summary>
          <div className="mt-3"><ActionForm key={audience + text.body.length + text.title} action={saveContractDraft} button="Salvar texto" className="grid gap-4">
            <input type="hidden" name="audience" value={audience} /><Input name="title" label="Título" required minLength={5} maxLength={150} defaultValue={text.title} />
            <div><label className="label" htmlFor="body">Texto do contrato</label><textarea id="body" name="body" required rows={22} maxLength={60000} defaultValue={text.body} className="field font-mono text-sm!" aria-describedby="body-dica" /><p id="body-dica" className="mt-1 text-sm text-muted">Deixe os campos entre colchetes, como [CNPJ DA MLOG]: o sistema preenche. Títulos usam número, ponto e letras maiúsculas.</p></div>
          </ActionForm></div></details>
      </Card>
      <Card title="Aceites" intro={rows.length ? undefined : "Os aceites aparecem aqui."}><ul className="divide-y divide-line">{rows.map((a) => <li key={a.id} className="py-3"><Link className="font-semibold underline" href={pro ? `/admin/profissionais/${a.professional_id}` : `/admin/empresas/${a.company_id}`}>{a.party_name}</Link><p>Versão {all.find((v) => v.id === a.version_id)?.number}, {!pro && `por ${a.signer_name}, ${a.signer_role}, `}em {dateTime(a.accepted_at)}</p></li>)}</ul></Card>
    </>
  );
}
