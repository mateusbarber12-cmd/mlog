"use client";
import { createClient } from "@supabase/supabase-js";
import type { FormState } from "@/lib/parse";
import { finishUpload, startUpload, type UploadTarget } from "@/lib/registration-actions";
import { ActionForm } from "./action-form";

/** Envia o arquivo direto ao armazenamento privado e depois registra o documento. */
export function UploadForm({ id, target, typeId = 0, hasExpiry, label, receiver, button = "Enviar" }: { receiver?: boolean; button?: string; id: string; target: UploadTarget; typeId?: number; hasExpiry?: boolean; label: string }) {
  async function send(_: FormState, form: FormData): Promise<FormState> {
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) return { error: "Escolha um arquivo." };
    try {
      const start = await startUpload(target, file.type, file.size);
      if ("error" in start) return start;
      const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
      const { error } = await db.storage.from("documents").uploadToSignedUrl(start.path, start.token, file);
      if (error) return { error: "O envio falhou. Confira sua conexão e tente de novo." };
      return await finishUpload(target, start.path, typeId, String(form.get("expires") ?? ""), String(form.get("receiver") ?? ""));
    } catch {
      return { error: "O envio falhou. Confira sua conexão e tente de novo." };
    }
  }
  return (
    <ActionForm action={send} button={button} resetOnOk className="grid gap-3 sm:grid-cols-2">
      <div><label className="label" htmlFor={`${id}-file`}>{label} (PDF, JPG ou PNG)</label><input id={`${id}-file`} name="file" type="file" required accept="application/pdf,image/jpeg,image/png" className="field" /></div>
      {receiver && <div><label className="label" htmlFor={`${id}-rec`}>Quem recebeu ou acompanhou</label><input id={`${id}-rec`} name="receiver" required minLength={3} maxLength={120} className="field" /></div>}
      {hasExpiry && <div><label className="label" htmlFor={`${id}-exp`}>Validade</label><input id={`${id}-exp`} name="expires" type="date" required className="field" /></div>}
    </ActionForm>
  );
}
