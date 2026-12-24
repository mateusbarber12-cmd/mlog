"use server";
// Cada passo do serviço é uma função do banco, que confere quem age e a etapa atual.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAccount } from "./auth";
import { dbError } from "./db-errors";
import { bahiaTime } from "./format";
import { firstError, moneyField, type FormState } from "./parse";
import { createClient } from "./supabase/server";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
async function run(name: string, args: Record<string, unknown>, ok: string): Promise<FormState> {
  if (!(await getAccount())) redirect("/login");
  const { error } = await (await createClient()).rpc(name, args);
  if (error) return dbError(error);
  revalidatePath("/conta", "layout"); revalidatePath("/admin", "layout");
  return { ok };
}

export async function publishService(_: FormState, form: FormData): Promise<FormState> {
  const account = await getAccount();
  if (!account) redirect("/login");
  const decimal = (k: string) => text(form, k).replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  const p = z.object({
    company_id: z.uuid("Escolha a empresa."), modality_id: z.string().min(1, "Escolha a modalidade."), price: moneyField("Informe o valor.").refine((v) => v > 0, "Informe um valor maior que zero."),
    units: z.string().regex(/^\d{1,2}$/, "Informe de 1 a 60 diárias."), weight: z.string().regex(/^(\d{1,8}(\.\d{1,2})?)?$/, "Peso inválido."), volume: z.string().regex(/^(\d{1,6}(\.\d{1,3})?)?$/, "Volume inválido."),
  }).safeParse({ company_id: text(form, "company_id"), modality_id: text(form, "modality_id"), price: text(form, "price"), units: text(form, "units") || "1", weight: decimal("weight"), volume: decimal("volume") });
  if (!p.success) return { error: firstError(p.error) };
  const db = await createClient();
  const { data: modality } = await db.from("service_modalities").select("unit").eq("id", p.data.modality_id).maybeSingle();
  const units = modality?.unit === "per_day" ? Number(p.data.units) : 1;
  const vehicle = text(form, "vehicle_id");
  if (form.get("intent") === "preview") {
    const own = vehicle ? (await db.from("vehicles").select("vehicle_type_id").eq("id", vehicle).maybeSingle()).data?.vehicle_type_id : null;
    const { data, error } = await db.rpc("quote_service", { p_modality: Number(p.data.modality_id), p_unit_price_cents: p.data.price, p_units: units, p_company: p.data.company_id, p_vehicle_type: own ?? (Number(form.get("vehicle_type_id")) || null), p_region: Number(form.get("origin_region_id")) || null });
    return error ? dbError(error) : { quote: data };
  }
  const starts_at = bahiaTime(text(form, "starts_at")), due_at = bahiaTime(text(form, "due_at"));
  if (!starts_at || !due_at) return { error: "Informe o início e o término." };
  const { data, error } = await db.rpc("publish_service", { d: {
    company_id: p.data.company_id, modality_id: p.data.modality_id, origin: text(form, "origin"), origin_region_id: text(form, "origin_region_id"), destination: text(form, "destination"), destination_region_id: text(form, "destination_region_id"),
    starts_at, due_at, vehicle_type_id: text(form, "vehicle_type_id") || null, vehicle_id: vehicle, weight_kg: p.data.weight, volume_m3: p.data.volume, unit_price_cents: p.data.price, units, notes: text(form, "notes"),
  } });
  if (error) return dbError(error);
  revalidatePath("/conta", "layout"); revalidatePath("/admin", "layout");
  redirect(`${account.roles.length ? "/admin" : "/conta"}/servicos/${data}`);
}

export async function answerOffer(_: FormState, f: FormData) { const yes = f.get("yes") === "true"; return run("answer_offer", { p_service: text(f, "id"), p_interested: yes }, yes ? "Candidatura enviada." : ""); }
export async function chooseProfessional(_: FormState, f: FormData) { return run("choose_professional", { p_service: text(f, "id"), p_professional: text(f, "professional_id") }, ""); }
export async function answerChoice(_: FormState, f: FormData): Promise<FormState> {
  const yes = f.get("yes") === "true", state = await run("answer_choice", { p_service: text(f, "id"), p_accept: yes, p_vehicle: text(f, "vehicle_id") || null }, "");
  if (!state.error && !yes && !(await getAccount())?.roles.length) redirect("/conta/ofertas");
  return state;
}
export async function startService(_: FormState, f: FormData) { return run("start_service", { p_service: text(f, "id") }, ""); }
export async function setCiot(_: FormState, f: FormData) { return run("set_ciot", { p_service: text(f, "id"), p_ciot: text(f, "ciot").replace(/\D/g, "") }, "CIOT registrado."); }
export async function confirmDelivery(_: FormState, f: FormData) { return run("confirm_delivery", { p_service: text(f, "id"), p_rating: Number(f.get("rating")) || null, p_comment: text(f, "comment") }, ""); }
export async function cancelService(_: FormState, f: FormData) { return run("cancel_service", { p_service: text(f, "id"), p_reason: text(f, "reason") }, ""); }
export async function leaveService(_: FormState, f: FormData): Promise<FormState> {
  const state = await run("leave_service", { p_service: text(f, "id"), p_reason: text(f, "reason") }, "");
  if (!state.error && !(await getAccount())?.roles.length) redirect("/conta/servicos");
  return state;
}
export async function reportOccurrence(_: FormState, f: FormData) { return run("report_occurrence", { p_service: text(f, "id"), p_severity: z.enum(["low", "medium", "high"]).catch("medium").parse(f.get("severity")), p_description: text(f, "description") }, "Ocorrência registrada."); }
export async function resolveOccurrence(_: FormState, f: FormData) { return run("resolve_occurrence", { p_id: text(f, "id"), p_resolution: text(f, "resolution") }, ""); }
export async function setInvoice(_: FormState, f: FormData) { return run("set_invoice", { p_service: text(f, "id"), p_number: text(f, "number") }, "Nota fiscal salva."); }
export async function releasePayment(_: FormState, f: FormData) { return run("release_payment", { p_service: text(f, "id") }, ""); }
