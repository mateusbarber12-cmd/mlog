"use client";
import { createClient } from "@supabase/supabase-js";
import type { FormState } from "@/lib/parse";
import { startUpload } from "@/lib/registration-actions";
import { submitInvoice } from "@/lib/service-actions";
import { ActionForm } from "./action-form";
import { Input } from "./fields";

const failed = { error: "O envio falhou. Confira sua conexão e tente de novo." };
/** Envia o arquivo ao armazenamento privado e registra a nota. */
export function InvoiceForm({ service, cents }: { service: string; cents: number }) {
  async function send(_: FormState, form: FormData): Promise<FormState> {
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) return { error: "Escolha o arquivo da nota." };
    try {
      const start = await startUpload({ invoiceFor: service }, file.type, file.size);
      if ("error" in start) return start;
      const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
      const { error } = await db.storage.from("documents").uploadToSignedUrl(start.path, start.token, file);
      if (error) return failed;
      return await submitInvoice(service, String(form.get("number") ?? ""), String(form.get("amount") ?? ""), start.path);
    } catch {
      return failed;
    }
  }
  return (
    <ActionForm action={send} button="Enviar nota" className="grid gap-4 sm:grid-cols-2">
      <Input name="number" label="Número da nota" required maxLength={60} />
      <Input name="amount" label="Valor da nota (R$)" inputMode="decimal" required hint={`Precisa ser igual ao do serviço: ${(cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}.`} />
      <div className="sm:col-span-2"><label className="label" htmlFor="nota-arquivo">Arquivo da nota (PDF, JPG ou PNG)</label><input id="nota-arquivo" name="file" type="file" required accept="application/pdf,image/jpeg,image/png" className="field" /></div>
    </ActionForm>
  );
}
