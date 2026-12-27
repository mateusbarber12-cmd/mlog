"use server";
// Ações usadas pelo dono do cadastro e pela equipe. Quem pode o quê é decidido nas funções do banco.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAccount } from "./auth";
import { dbError } from "./db-errors";
import { firstError, type FormState } from "./parse";
import { createClient } from "./supabase/server";

const done = (ok: string): FormState => { revalidatePath("/conta", "layout"); revalidatePath("/admin", "layout"); return { ok }; };
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const code = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, "");
const digits = (v: string) => v.replace(/\D/g, "");
const states = /^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/;
const contact = z.object({
  phone: z.string().regex(/^\d{10,11}$/, "Informe o telefone com DDD."), email: z.email("Informe um e-mail válido."), state: z.string().regex(states, "Informe uma UF válida."),
});
async function session() {
  const account = await getAccount();
  if (!account) redirect("/login");
  return { account, db: await createClient() };
}
const isOps = (roles: string[]) => roles.includes("admin") || roles.includes("operations");

export async function saveCompany(_: FormState, form: FormData): Promise<FormState> {
  const { account, db } = await session();
  const id = text(form, "id") || null;
  const d: Record<string, string> = Object.fromEntries(["legal_name", "trade_name", "contact_name", "email", "street", "street_number", "address_extra", "district", "city"].map((k) => [k, text(form, k)]));
  Object.assign(d, { cnpj: code(text(form, "cnpj")), phone: digits(text(form, "phone")), postal_code: digits(text(form, "postal_code")), state: text(form, "state").toUpperCase() });
  const p = contact.safeParse(d);
  if (!p.success) return { error: firstError(p.error) };
  if (d.postal_code.length !== 8) return { error: "Informe o CEP com 8 dígitos." };
  const { data, error } = await db.rpc("save_company", { p_id: id, d });
  if (error) return dbError(error);
  const state = done("Dados salvos.");
  if (!id && isOps(account.roles)) redirect(`/admin/empresas/${data}`);
  return state;
}

export async function saveProfessional(_: FormState, form: FormData): Promise<FormState> {
  const { account, db } = await session();
  const id = text(form, "id") || null;
  const d = {
    ...Object.fromEntries(["full_name", "email", "city", "rntrc", "cnh_expires_on"].map((k) => [k, text(form, k)])), kinds: form.getAll("kinds"),
    cpf: digits(text(form, "cpf")), business_cnpj: code(text(form, "business_cnpj")), phone: digits(text(form, "phone")), state: text(form, "state").toUpperCase(),
    cnh_number: digits(text(form, "cnh_number")), cnh_category: text(form, "cnh_category"),
  };
  const p = contact.safeParse({ ...d, email: text(form, "email") });
  if (!p.success) return { error: firstError(p.error) };
  const { data, error } = await db.rpc("save_professional", { p_id: id, d });
  if (error) return dbError(error);
  const state = done("Dados salvos.");
  if (!id && isOps(account.roles)) redirect(`/admin/profissionais/${data}`);
  return state;
}

export async function saveRegions(_: FormState, form: FormData): Promise<FormState> {
  const { db } = await session();
  const { error } = await db.rpc("set_regions", { p_professional: text(form, "id"), p_regions: form.getAll("regions").map(Number) });
  return error ? dbError(error) : done("Cidades salvas.");
}

export async function addVehicle(_: FormState, form: FormData): Promise<FormState> {
  const { db } = await session();
  const capacity = digits(text(form, "capacity"));
  if (!capacity || +capacity < 1 || +capacity > 100000) return { error: "Informe a capacidade em kg." };
  const { error } = await db.rpc("add_vehicle", {
    p_professional: text(form, "professional_id") || null, p_company: text(form, "company_id") || null,
    p_plate: code(text(form, "plate")), p_type: Number(form.get("vehicle_type_id")), p_capacity: Number(capacity), p_body: text(form, "body") || null,
  });
  return error ? dbError(error) : done("Veículo cadastrado.");
}

export async function toggleVehicle(_: FormState, form: FormData): Promise<FormState> {
  const { db } = await session();
  const { error } = await db.rpc("set_vehicle_active", { p_vehicle: text(form, "id"), p_active: form.get("active") === "true" });
  return error ? dbError(error) : done("");
}

export async function savePaymentAccount(_: FormState, form: FormData): Promise<FormState> {
  const { db } = await session();
  const type = text(form, "pix_type"), key = text(form, "pix_key");
  const { error } = await db.rpc("save_payment_account", {
    p_holder: text(form, "holder"), p_relation: text(form, "relation"), p_document: code(text(form, "document")), p_pix_type: type,
    p_pix_key: type === "cnpj" ? code(key) : type === "cpf" ? digits(key) : type === "phone" ? digits(key).replace(/^55(?=\d{10,11}$)/, "") : key.toLowerCase(),
  });
  return error ? dbError(error) : done("Conta salva.");
}

const extensions: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };
export type UploadTarget = { professionalId?: string; vehicleId?: string; serviceId?: string };

/** Autoriza o envio direto do navegador ao armazenamento privado. */
export async function startUpload(target: UploadTarget, type: string, size: number): Promise<{ path: string; token: string } | { error: string }> {
  const { db } = await session();
  if (!extensions[type]) return { error: "Envie um arquivo PDF, JPG ou PNG." };
  if (size > 10485760) return { error: "O arquivo passa de 10 MB." };
  let folder = `professional/${target.professionalId}`;
  if (target.serviceId) folder = `service/${target.serviceId}`;
  if (target.vehicleId) {
    const { data } = await db.from("vehicles").select("owner_company_id, owner_professional_id").eq("id", target.vehicleId).maybeSingle();
    if (!data) return { error: "Veículo não encontrado." };
    folder = data.owner_company_id ? `company/${data.owner_company_id}` : `professional/${data.owner_professional_id}`;
  }
  const { data, error } = await db.storage.from("documents").createSignedUploadUrl(`${folder}/${crypto.randomUUID()}.${extensions[type]}`);
  if (error) { console.error("upload", error.message); return { error: "Não foi possível enviar o arquivo. Tente de novo." }; }
  return { path: data.path, token: data.token };
}

export async function finishUpload(target: UploadTarget, path: string, typeId: number, expires: string, receiver = ""): Promise<FormState> {
  const { db } = await session();
  const { error } = target.serviceId
    ? await db.rpc("deliver_service", { p_service: target.serviceId, p_path: path, p_receiver: receiver })
    : target.vehicleId
    ? await db.rpc("add_vehicle_document", { p_vehicle: target.vehicleId, p_path: path })
    : await db.rpc("add_document", { p_professional: target.professionalId, p_type: typeId, p_path: path, p_expires: expires || null });
  return error ? dbError(error) : done("Documento enviado.");
}
