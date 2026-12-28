"use client";
import { createClient } from "@supabase/supabase-js";
import { AlertTriangle, ReceiptText, Route } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { claims, fines, problems } from "@/lib/incidents";
import type { FormState } from "@/lib/parse";
import { startUpload } from "@/lib/registration-actions";
import { attachIncidentFile, reportIncident } from "@/lib/service-actions";
import { ActionForm } from "./action-form";
import { Input, Select } from "./fields";

type Kind = "claim" | "fine" | "other";
const MAX = 5, accept = "application/pdf,image/jpeg,image/png";
/** Envia um arquivo ao armazenamento privado e liga à ocorrência. Devolve a mensagem de erro, se houver. */
async function send(id: string, file: File) {
  try {
    const start = await startUpload({ occurrenceId: id }, file.type, file.size);
    if ("error" in start) return start.error;
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
    const { error } = await db.storage.from("documents").uploadToSignedUrl(start.path, start.token, file);
    return error ? "O envio falhou. Confira sua conexão e tente de novo." : (await attachIncidentFile(id, start.path)).error;
  } catch { return "O envio falhou. Confira sua conexão e tente de novo."; }
}
const picked = (f: FormData) => f.getAll("files").filter((x): x is File => x instanceof File && x.size > 0);

export function IncidentForm({ services, serviceId, base, start = "claim", current, now }: { services?: { value: string; label: string }[]; serviceId?: string; base: string; start?: Kind; current?: string; now?: string }) {
  const [kind, setKind] = useState<Kind>(start), [injured, setInjured] = useState(""), [saved, setSaved] = useState<{ service: string; error: string } | null>(null), router = useRouter();
  const claim = kind === "claim", fine = kind === "fine", options = Object.entries(claim ? claims : fine ? fines : problems);
  async function submit(_: FormState, f: FormData): Promise<FormState> {
    const files = picked(f); f.delete("files");
    if (files.length > MAX) return { error: `Escolha até ${MAX} arquivos.` };
    const r = await reportIncident(f);
    if ("error" in r) return { error: r.error };
    for (const file of files) { const error = await send(r.id, file); if (error) { setSaved({ service: r.service, error: `${file.name}: ${error}` }); return {}; } }
    if (serviceId) { setSaved({ service: r.service, error: "" }); router.refresh(); } else router.push(`${base}/${r.service}#ocorrencias`);
    return { ok: "Registrado." };
  }
  if (saved && !saved.error) return <p role="status" className="font-semibold">Registrado. Veja na lista acima.</p>;
  if (saved) return <div role="alert"><p className="font-semibold">A ocorrência foi registrada, mas um arquivo não foi enviado.</p><p className="mt-1">{saved.error}</p><a className="btn-dark mt-4" href={`${base}/${saved.service}#ocorrencias`}>Abrir e enviar de novo</a></div>;
  return (
    <ActionForm action={submit} button={claim ? "Registrar sinistro" : fine ? "Registrar infração" : "Registrar problema"} tone="btn-main" className="grid gap-6">
      <fieldset><legend className="label">O que você quer registrar?</legend><div className="mt-1 grid gap-3 sm:grid-cols-3">{([["other", "Problema na rota", "Atraso, recusa, endereço ou defeito", Route], ["claim", "Sinistro", "Acidente, dano, roubo ou perda", AlertTriangle], ["fine", "Infração", "Multa de trânsito recebida", ReceiptText]] as const).map(([v, t, d, Icon]) => (
        <label key={v} className="flex cursor-pointer items-center gap-3 rounded-2xl border border-line p-4 has-checked:border-brand has-checked:bg-peach has-focus-visible:outline-2 has-focus-visible:outline-brand-dark"><input type="radio" name="kind" value={v} checked={kind === v} onChange={() => setKind(v)} className="size-5 shrink-0 accent-brand-dark" /><Icon aria-hidden className="size-6 shrink-0 text-brand-dark" strokeWidth={1.6} /><span><span className="block font-semibold">{t}</span><span className="block text-sm text-muted">{d}</span></span></label>))}</div></fieldset>
      {services ? <Select name="id" label="Serviço" empty="Escolha" required defaultValue={current} options={services} /> : <input type="hidden" name="id" value={serviceId} />}
      <fieldset key={kind}><legend className="label">Categoria</legend><div className="mt-1 grid gap-3 sm:grid-cols-2">{options.map(([v, [t, d]]) => (
        <label key={v} className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line p-4 has-checked:border-brand has-checked:bg-peach has-focus-visible:outline-2 has-focus-visible:outline-brand-dark"><input type="radio" name="category" value={v} required className="mt-0.5 size-5 shrink-0 accent-brand-dark" /><span><span className="block font-semibold">{t}</span><span className="block text-sm text-muted">{d}</span></span></label>))}</div></fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input id="inc-when" name="happened_at" label="Quando aconteceu" type="datetime-local" required defaultValue={now} />
        <Input id="inc-place" name="place" label="Onde aconteceu" required minLength={3} maxLength={200} placeholder="Rua, bairro e cidade" />
        {claim ? <>
          <div><label className="label" htmlFor="inc-injured">Alguém se feriu?</label><select id="inc-injured" name="injured" required className="field" value={injured} onChange={(e) => setInjured(e.target.value)}><option value="">Escolha</option><option value="false">Não</option><option value="true">Sim</option></select></div>
          <Input id="inc-bo" name="police_report" label="Número do boletim (opcional)" maxLength={40} />
          <Input id="inc-amount" name="amount" label="Prejuízo estimado em R$ (opcional)" inputMode="decimal" />
        </> : fine && <>
          <Input id="inc-number" name="fine_number" label="Número do auto (opcional)" minLength={3} maxLength={40} />
          <Input id="inc-amount" name="amount" label="Valor da multa em R$ (opcional)" inputMode="decimal" />
          <Input id="inc-due" name="due_on" label="Prazo para defesa (opcional)" type="date" />
        </>}
      </div>
      {claim && injured === "true" && <p role="alert" className="rounded-2xl bg-red-50 p-4 font-medium text-red-900">Primeiro, peça socorro: SAMU 192, Bombeiros 193, Polícia 190. Registre aqui depois.</p>}
      <div><label className="label" htmlFor="inc-desc">O que aconteceu</label><textarea id="inc-desc" name="description" required minLength={5} maxLength={500} rows={4} className="field" /></div>
      <div><label className="label" htmlFor="inc-files">{claim ? "Fotos e boletim" : fine ? "Foto ou PDF da notificação" : "Fotos do local, da carga ou do documento"} (opcional)</label><input id="inc-files" name="files" type="file" multiple accept={accept} className="field" aria-describedby="inc-files-dica" /><p id="inc-files-dica" className="mt-1 text-sm text-muted">Até {MAX} arquivos, de 10 MB cada. A empresa, o profissional do serviço e a Mlog podem ver.</p></div>
      <p className="text-sm text-muted">O registro não cobra nem desconta nada de ninguém. A Mlog analisa e fala com os dois lados.</p>
    </ActionForm>
  );
}

export function IncidentFiles({ id }: { id: string }) {
  const router = useRouter();
  async function submit(_: FormState, f: FormData): Promise<FormState> {
    const files = picked(f);
    if (!files.length || files.length > MAX) return { error: `Escolha de 1 a ${MAX} arquivos.` };
    for (const file of files) { const error = await send(id, file); if (error) { router.refresh(); return { error: `${file.name}: ${error}` }; } }
    router.refresh();
    return { ok: "Enviado." };
  }
  return <details><summary className="flex min-h-11 cursor-pointer items-center underline">Enviar fotos ou documentos</summary><ActionForm action={submit} button="Enviar arquivos" resetOnOk className="grid max-w-md gap-3"><div><label className="label" htmlFor={`f-${id}`}>Arquivos (PDF, JPG ou PNG)</label><input id={`f-${id}`} name="files" type="file" multiple required accept={accept} className="field" /></div></ActionForm></details>;
}
