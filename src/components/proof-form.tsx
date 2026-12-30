"use client";
import { createClient } from "@supabase/supabase-js";
import { Camera } from "lucide-react";
import { useState } from "react";
import type { FormState } from "@/lib/parse";
import { sendProofs, startUpload } from "@/lib/registration-actions";
import { ActionForm } from "./action-form";
import { Input } from "./fields";

const MAX = 30, key = (f: File) => `${f.name}-${f.size}-${f.lastModified}`;
/** Conclusão do serviço: a pessoa junta as fotos aos poucos, confere na tela e envia todas de uma vez. */
export function ProofForm({ serviceId, stubs, stops, done }: { serviceId: string; stubs: boolean; stops: number | null; done: boolean }) {
  const [items, setItems] = useState<{ file: File; url: string }[]>([]), [count, setCount] = useState(""), [step, setStep] = useState("");
  const files = items.map((x) => x.file), need = stops ?? 1, short = stubs && !done && count !== "" && Number(count) < need;
  async function submit(_: FormState, form: FormData): Promise<FormState> {
    if (!files.length) return { error: stubs ? "Adicione as fotos dos canhotos." : "Adicione a foto do comprovante." };
    if (files.length > MAX) return { error: `Envie até ${MAX} fotos por vez.` };
    try {
      const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } }), paths: string[] = [];
      for (const [i, file] of files.entries()) {
        setStep(`Enviando foto ${i + 1} de ${files.length}`);
        const start = await startUpload({ serviceId }, file.type, file.size);
        if ("error" in start) return { error: `Foto ${i + 1}: ${start.error}` };
        const { error } = await db.storage.from("documents").uploadToSignedUrl(start.path, start.token, file);
        if (error) return { error: `A foto ${i + 1} não foi enviada. Confira sua conexão e tente de novo.` };
        paths.push(start.path);
      }
      const text = (n: string) => String(form.get(n) ?? "").trim(), r = await sendProofs(serviceId, paths, { receiver: text("receiver"), stubs: text("stubs"), note: text("note") });
      if (!r.error) { items.forEach((x) => URL.revokeObjectURL(x.url)); setItems([]); }
      return r;
    } catch { return { error: "O envio falhou. Confira sua conexão e tente de novo." }; } finally { setStep(""); }
  }
  return (
    <ActionForm action={submit} button={done ? "Enviar fotos" : "Concluir serviço"} className="grid max-w-xl gap-4">
      <div>
        <label className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#b9c4cf] bg-[#f8fafc] px-4 font-semibold text-brand-dark has-focus-visible:outline-2 has-focus-visible:outline-brand-dark"><Camera aria-hidden className="size-5.5" strokeWidth={1.8} />{files.length ? "Adicionar mais fotos" : stubs ? "Fotografar os canhotos" : "Fotografar o comprovante"}
          <input type="file" multiple accept="image/jpeg,image/png,application/pdf" className="sr-only" onChange={(e) => { const more = [...(e.target.files ?? [])]; e.target.value = ""; setItems([...items, ...more.filter((f) => !files.some((o) => key(o) === key(f))).map((file) => ({ file, url: URL.createObjectURL(file) }))]); }} /></label>
        <p className="mt-1.5 text-sm text-muted">{stubs ? "Pode juntar vários canhotos na mesma foto, se der para ler todos." : "Foto legível ou PDF."} Até {MAX} fotos.</p>
        {files.length > 0 && <ul aria-label="Fotos escolhidas" className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-4">{items.map(({ file: f, url }, i) => <li key={key(f)}>
          {f.type.startsWith("image/") 
            // eslint-disable-next-line @next/next/no-img-element -- prévia local, ainda não enviada
            ? <img src={url} alt={`Foto ${i + 1}`} className="aspect-square w-full rounded-xl border border-line object-cover" /> : <span className="grid aspect-square place-items-center overflow-hidden rounded-xl border border-line bg-[#f8fafc] p-2 text-center text-xs [overflow-wrap:anywhere]">{f.name}</span>}
          <button type="button" className="min-h-11 w-full text-sm underline" aria-label={`Tirar foto ${i + 1}`} onClick={() => { URL.revokeObjectURL(url); setItems(items.filter((x) => x.url !== url)); }}>Tirar</button></li>)}</ul>}
      </div>
      {!done && (stubs ? <>
        <div><label className="label" htmlFor="stubs">Quantos canhotos assinados você tem?</label><input id="stubs" name="stubs" inputMode="numeric" pattern="[0-9]{1,3}" required value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, "").slice(0, 3))} className="field" aria-describedby="stubs-dica" /><p id="stubs-dica" className="mt-1 text-sm text-muted">{stops ? `Esta carga tem ${stops} ${stops === 1 ? "entrega" : "entregas"}.` : "Conte um por entrega."}</p></div>
        {short && <Input id="stub-note" name="note" label="O que aconteceu com os que faltam? (a empresa vai ver)" required minLength={5} maxLength={500} />}
      </> : <Input id="proof-rec" name="receiver" label="Quem acompanhou o serviço" required minLength={3} maxLength={120} />)}
      <p role="status" className="text-sm font-medium empty:hidden">{step}</p>
    </ActionForm>
  );
}
