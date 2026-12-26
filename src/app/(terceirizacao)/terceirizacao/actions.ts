"use server";
import { z } from "zod";
import { scheduleOptions, serviceOptions, startOptions } from "@/lib/outsourcing";
import { createClient } from "@/lib/supabase/server";

const text = (max: number) => z.string().trim().max(max, `Use até ${max.toLocaleString("pt-BR")} letras.`);
const schema = z.object({
  services: z.array(z.enum(serviceOptions)).min(1, "Escolha pelo menos um serviço."),
  people: z.string().trim().regex(/^\d{1,4}$/, "Informe quantas pessoas, só com números.").transform(Number).refine((v) => v >= 1 && v <= 5000, "Informe de 1 a 5.000 pessoas."),
  schedule: z.enum(scheduleOptions, { error: "Escolha a escala." }),
  start: z.enum(startOptions, { error: "Escolha quando quer começar." }),
  name: text(120).min(2, "Informe seu nome."),
  company: text(160).min(2, "Informe o nome da empresa."),
  phone: z.string().transform((v) => v.replace(/\D/g, "")).refine((v) => /^\d{10,11}$/.test(v), "Informe o telefone com DDD."),
  email: z.string().trim().max(200).pipe(z.email("Informe um e-mail válido.")),
  city: text(100).min(2, "Informe a cidade do serviço."),
  message: text(2000),
});
export type QuoteState = { ok?: boolean; error?: string; fields?: Record<string, string[] | undefined> };

export async function sendQuote(_: QuoteState, form: FormData): Promise<QuoteState> {
  if (form.get("site")) return { ok: true }; // campo invisível: só robôs preenchem
  const get = (k: string) => String(form.get(k) ?? "");
  const parsed = schema.safeParse({ services: form.getAll("services").map(String), ...Object.fromEntries(["people", "schedule", "start", "name", "company", "phone", "email", "city", "message"].map((k) => [k, get(k)])) });
  if (!parsed.success) return { error: "Confira os campos destacados.", fields: z.flattenError(parsed.error).fieldErrors };
  const d = parsed.data;
  const { error } = await (await createClient()).rpc("submit_quote_request", {
    p_name: d.name, p_email: d.email, p_phone: d.phone, p_company_name: d.company, p_city: d.city,
    p_services: d.services, p_people: d.people, p_schedule: d.schedule, p_start: d.start, p_message: d.message,
  });
  if (!error) return { ok: true };
  if (error.message.includes("rate_limited")) return { error: "Já recebemos seus pedidos recentes. Tente de novo em uma hora." };
  console.error("quote", error.code);
  return { error: "Não foi possível enviar agora. Seus dados continuam no formulário; tente de novo em instantes." };
}
