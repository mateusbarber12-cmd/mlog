"use server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  kind: z.enum(["company", "driver", "helper", "candidate", "other"], { error: "Escolha seu perfil." }),
  name: z.string().trim().min(2, "Informe seu nome.").max(120, "Use até 120 letras."),
  company: z.string().trim().max(160, "Use até 160 letras."),
  email: z.string().trim().max(200).pipe(z.email("Informe um e-mail válido.")),
  phone: z.string().transform((v) => v.replace(/\D/g, "")).refine((v) => /^\d{10,11}$/.test(v), "Informe o telefone com DDD."),
  city: z.string().trim().max(100, "Use até 100 letras."),
  message: z.string().trim().max(2000, "Use até 2.000 letras."),
}).refine((d) => d.kind !== "company" || d.company.length > 1, { path: ["company"], error: "Informe o nome da empresa." })
  .refine((d) => d.kind !== "candidate" || d.city.length > 1, { path: ["city"], error: "Informe a cidade onde você mora." })
  .refine((d) => d.kind !== "candidate" || d.message.length > 2, { path: ["message"], error: "Informe qual função você faz." });

export type ContactState = { ok?: boolean; error?: string; fields?: Record<string, string[] | undefined>; values?: Record<string, string> };

export async function sendContact(_: ContactState, form: FormData): Promise<ContactState> {
  const values = Object.fromEntries(["kind", "name", "company", "email", "phone", "city", "message"].map((k) => [k, String(form.get(k) ?? "")]));
  if (form.get("site")) return { ok: true }; // campo invisível: só robôs preenchem
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { fields: z.flattenError(parsed.error).fieldErrors, values };
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_contact_request", {
    p_kind: d.kind, p_name: d.name, p_email: d.email, p_phone: d.phone,
    p_company_name: d.company, p_city: d.city, p_message: d.message,
  });
  if (!error) return { ok: true };
  if (error.message.includes("rate_limited")) return { error: "Já recebemos seus envios recentes. Tente de novo em uma hora.", values };
  console.error("contact", error.code);
  return { error: "Não foi possível enviar agora. Seus dados continuam no formulário; tente de novo em instantes.", values };
}
