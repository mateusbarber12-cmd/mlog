"use server";
import { revalidatePath } from "next/cache";
import { axleList } from "./axles";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { today } from "@/lib/format";
import { firstError, moneyField, optionalId, optionalMoney, percentField, wholeNumber, type FormState } from "@/lib/parse";
import { createClient } from "@/lib/supabase/server";

const fail = (error: { code?: string; message: string }): FormState => {
  if (error.code === "23505") return { error: "Já existe um cadastro com esse nome." };
  if (error.message === "no_fee_rule") return { error: "Nenhuma taxa vale para este caso. Crie uma taxa padrão." };
  console.error("configuracoes", error.code, error.message);
  return { error: "Não foi possível salvar. Tente de novo em instantes." };
};
async function admin() {
  await requireStaff("admin");
  return createClient();
}
const done = (ok: string): FormState => { revalidatePath("/admin/configuracoes", "layout"); return { ok }; };

const feeSchema = z.object({
  modality_id: optionalId, company_id: optionalId, vehicle_type_id: optionalId,
  percent_bp: percentField, fixed_cents: optionalMoney("Valor fixo inválido."),
  min_cents: optionalMoney("Taxa mínima inválida."), max_cents: optionalMoney("Taxa máxima inválida."),
  monthly_units_from: wholeNumber(0, 100000, "Volume inicial"),
  monthly_units_to: z.string().trim().refine((v) => v === "" || /^\d{1,6}$/.test(v), "Volume final inválido.").transform((v) => (v ? Number(v) : null)),
}).refine((d) => d.percent_bp > 0 || d.fixed_cents, "Informe um percentual ou um valor fixo.")
  .refine((d) => d.min_cents === null || d.max_cents === null || d.max_cents >= d.min_cents, "A taxa máxima deve ser maior que a mínima.")
  .refine((d) => d.monthly_units_to === null || d.monthly_units_to >= d.monthly_units_from, "O volume final deve ser maior que o inicial.");

export async function addFee(_: FormState, form: FormData): Promise<FormState> {
  const db = await admin();
  const p = feeSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: firstError(p.error) };
  const { error } = await db.from("fee_rules").insert({ ...p.data, fixed_cents: p.data.fixed_cents ?? 0 });
  return error ? fail(error) : done("Taxa criada.");
}

export async function endFee(_: FormState, form: FormData): Promise<FormState> {
  const db = await admin();
  const id = z.coerce.number().int().parse(form.get("id"));
  const { data } = await db.from("fee_rules").select("*").eq("active", true);
  const general = (data ?? []).filter((r) => !r.company_id && !r.contract_id && !r.modality_id && !r.vehicle_type_id && r.monthly_units_from === 0 && r.monthly_units_to === null);
  if (general.length === 1 && general[0].id === id) return { error: "Esta é a única taxa padrão. Crie outra antes de encerrar." };
  const { error } = await db.from("fee_rules").update({ active: false, valid_to: today() }).eq("id", id);
  return error ? fail(error) : done("Taxa encerrada.");
}

export async function simulate(_: FormState, form: FormData): Promise<FormState> {
  const db = await admin();
  const p = z.object({
    modality_id: z.string(), company_id: optionalId, vehicle_type_id: optionalId, price: moneyField("Informe o valor."),
    units: wholeNumber(1, 1000, "Quantidade"), monthly: wholeNumber(1, 100000, "Volume no mês"),
  }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: firstError(p.error) };
  if (p.data.price === 0) return { error: "Informe um valor maior que zero." };
  const { data, error } = await db.rpc("quote_service", {
    p_modality: Number(p.data.modality_id), p_unit_price_cents: p.data.price, p_units: p.data.units,
    p_company: p.data.company_id, p_vehicle_type: p.data.vehicle_type_id && Number(p.data.vehicle_type_id), p_monthly_units: p.data.monthly,
  });
  return error ? fail(error) : { quote: data };
}

export async function saveConditions(_: FormState, form: FormData): Promise<FormState> {
  const db = await admin();
  const p = z.object({
    company_id: optionalId, free_cancel_hours: wholeNumber(0, 720, "Prazo sem multa"), late_cancel_bp: percentField, confirm_hours: wholeNumber(24, 720, "Prazo de confirmação"),
    late_cancel_professional_bp: percentField, release_days: wholeNumber(0, 90, "Prazo de liberação"),
    requires_invoice: z.string().optional().transform((v) => v === "on"),
  }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: firstError(p.error) };
  const { error } = await db.from("commercial_rules").upsert(p.data, { onConflict: "company_id" });
  return error ? fail(error) : done("Condições salvas. Valem para os próximos serviços.");
}

export async function addMinimum(_: FormState, form: FormData): Promise<FormState> {
  const db = await admin();
  const p = z.object({ modality_id: z.string(), vehicle_type_id: optionalId, region_id: optionalId, minimum_cents: moneyField("Informe o valor mínimo.") })
    .refine((d) => d.minimum_cents > 0, "Informe um valor maior que zero.").safeParse(Object.fromEntries(form));
  if (!p.success) return { error: firstError(p.error) };
  const { error } = await db.from("minimum_rates").insert(p.data);
  return error ? fail(error) : done("Valor mínimo criado.");
}

export async function endMinimum(_: FormState, form: FormData): Promise<FormState> {
  const db = await admin();
  const yesterday = new Date(new Date(`${today()}T12:00:00Z`).getTime() - 864e5).toISOString().slice(0, 10);
  const { error } = await db.from("minimum_rates").update({ valid_to: yesterday }).eq("id", z.coerce.number().int().parse(form.get("id")));
  return error ? fail(error) : done("Valor mínimo encerrado.");
}

export async function toggle(_: FormState, form: FormData): Promise<FormState> {
  const db = await admin();
  const p = z.object({ table: z.enum(["service_modalities", "vehicle_types", "regions"]), id: z.coerce.number().int(), active: z.enum(["true", "false"]) }).parse(Object.fromEntries(form));
  const { error } = await db.from(p.table).update({ active: p.active === "true" }).eq("id", p.id);
  return error ? fail(error) : done("");
}

export async function addVehicleType(_: FormState, form: FormData): Promise<FormState> {
  const db = await admin();
  const name = String(form.get("name") ?? "").trim();
  if (name.length < 2 || name.length > 60) return { error: "Informe um nome de 2 a 60 letras." };
  const cnh = z.enum(["A", "B", "C", "D", "E"]).safeParse(form.get("cnh"));
  if (!cnh.success) return { error: "Escolha a categoria da CNH." };
  const { error } = await db.from("vehicle_types").insert({ name, cnh: cnh.data });
  return error ? fail(error) : done("Tipo de veículo criado.");
}

export async function addRegion(_: FormState, form: FormData): Promise<FormState> {
  const db = await admin();
  const p = z.object({
    city: z.string().trim().min(2, "Informe a cidade.").max(100), area: z.string().trim().max(100).transform((v) => v || null),
    state: z.string().trim().toUpperCase().regex(/^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/, "Informe uma UF válida."),
  }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: firstError(p.error) };
  const { error } = await db.from("regions").insert({ ...p.data, active: true });
  return error ? fail(error) : done("Cidade criada.");
}

/** Coeficientes oficiais do piso mínimo. Só entram os eixos com os dois números. */
export async function saveAnttRates(_: FormState, form: FormData): Promise<FormState> {
  const db = await admin(), rows: { axles: number; ccd: string; cc_cents: number }[] = [];
  if (form.get("sure") !== "1") return { error: "Confirme que conferiu os números." };
  for (const n of axleList) {
    const ccd = String(form.get(`ccd_${n}`) ?? "").trim().replace(",", "."), cc = String(form.get(`cc_${n}`) ?? "").trim();
    if (!ccd && !cc) continue;
    const value = moneyField("").safeParse(cc);
    if (!/^\d{1,3}(\.\d{1,4})?$/.test(ccd) || Number(ccd) <= 0 || !value.success) return { error: `Confira os números de ${n} eixos. O CCD usa vírgula, como 1,2345.` };
    rows.push({ axles: n, ccd, cc_cents: value.data });
  }
  if (!rows.length) return { error: "Preencha pelo menos uma quantidade de eixos." };
  const { error } = await db.rpc("save_antt_rates", { p_cargo: String(form.get("cargo")), p_valid_from: String(form.get("valid_from")) || null, p_source: String(form.get("source") ?? ""), p_rows: rows });
  return error ? { error: error.message === "invalid_rates" ? "Confira a data, a portaria e os números." : fail(error).error } : done("Tabela salva.");
}
export async function setFloorAxles(_: FormState, form: FormData): Promise<FormState> {
  const db = await admin();
  const { error } = await db.rpc("set_floor_axles", { p_type: Number(form.get("id")), p_axles: Number(form.get("axles")) });
  return error ? fail(error) : done("Salvo.");
}
