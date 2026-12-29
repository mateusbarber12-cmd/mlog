"use server";
// Cada passo do serviço é uma função do banco, que confere quem age e a etapa atual.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAccount } from "./auth";
import { dbError } from "./db-errors";
import { bahiaTime } from "./format";
import { firstError, moneyField, type Floor, type FormState, toCents } from "./parse";
import { createClient } from "./supabase/server";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
async function run(name: string, args: Record<string, unknown>, ok: string): Promise<FormState> {
  if (!(await getAccount())) redirect("/login");
  const { error } = await (await createClient()).rpc(name, args);
  if (error) return dbError(error);
  revalidatePath("/conta", "layout"); revalidatePath("/admin", "layout");
  return { ok };
}

/** Tipo de carga, pedágio e seguro, iguais nos dois formulários de carga. */
function freightTerms(f: FormData): { error: string } | { data: Record<string, unknown> } {
  const toll = text(f, "toll"), by = text(f, "insurance_by"), value = toll === "company" ? moneyField("").safeParse(text(f, "toll_value")) : null;
  if (!text(f, "load_kind") || !text(f, "cargo")) return { error: "Informe se é lotação ou fracionada e o tipo de carga." };
  if (!toll || (value && !(value.success && value.data > 0))) return { error: toll ? "Informe o valor do vale-pedágio." : "Informe se há pedágio no trajeto." };
  if (!by || (by === "company" && (text(f, "insurer").length < 2 || text(f, "policy").length < 3))) return { error: by ? "Informe a seguradora e a apólice." : "Informe quem contratou o seguro." };
  return { data: { load_kind: text(f, "load_kind"), cargo: text(f, "cargo"), toll, toll_cents: value?.data ?? null, insurance_by: by, insurer: text(f, "insurer"), policy: text(f, "policy") } };
}
type FloorLoad = { km: string; price: number; times: number };
/** Piso de cada carga, para a simulação. Fica vazio quando faltam dados ou quando o piso não se aplica. */
async function floorsFor(form: FormData, vehicle: number | null, loads: FloorLoad[]): Promise<Floor[] | undefined> {
  if (text(form, "load_kind") !== "full" || !text(form, "cargo") || !vehicle || loads.some((l) => !/^\d{1,5}$/.test(l.km) || +l.km < 1)) return;
  const { data, error } = await (await createClient()).rpc("check_floors", { p_vehicle_type: vehicle, p_loads: loads.map((l) => ({ load_kind: "full", cargo: text(form, "cargo"), distance_km: +l.km })) });
  if (error) { console.error("floors", error.code); return; }
  const rows = data as { applies: boolean; cents: number | null }[];
  return rows[0].applies ? rows.map((r, i) => ({ cents: r.cents, below: r.cents !== null && loads[i].price * loads[i].times < r.cents })) : undefined;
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
  const { data: modality } = await db.from("service_modalities").select("unit, kind").eq("id", p.data.modality_id).maybeSingle();
  const units = modality?.unit === "per_day" ? Number(p.data.units) : modality?.unit === "per_stop" ? Number(text(form, "stops")) || 1 : 1;
  const vehicle = text(form, "vehicle_id");
  if (form.get("intent") === "preview") {
    const own = vehicle ? (await db.from("vehicles").select("vehicle_type_id").eq("id", vehicle).maybeSingle()).data?.vehicle_type_id : null;
    const { data, error } = await db.rpc("quote_service", { p_modality: Number(p.data.modality_id), p_unit_price_cents: p.data.price, p_units: units, p_company: p.data.company_id, p_vehicle_type: own ?? (Number(form.get("vehicle_type_id")) || null), p_region: Number(form.get("origin_region_id")) || null });
    return error ? dbError(error) : { quote: { ...data, floors: modality?.kind === "freight" ? await floorsFor(form, Number(form.get("vehicle_type_id")) || null, [{ km: text(form, "distance_km"), price: p.data.price, times: modality.unit === "per_stop" ? units : 1 }]) : undefined } };
  }
  const freight = modality?.kind === "freight" ? freightTerms(form) : { data: {} };
  if ("error" in freight) return freight;
  let places: Record<string, unknown> = {};
  if (modality?.kind === "freight") {
    let raw: unknown;
    try { raw = JSON.parse(text(form, "cities")); } catch { raw = []; }
    const list = citiesField.safeParse(raw), r = deliveryPlaces(list.success ? list.data : []);
    if ("error" in r) return { error: upper(r.error) };
    places = r.data;
  }
  const starts_at = bahiaTime(text(form, "starts_at")), due_at = bahiaTime(text(form, "due_at"));
  if (!starts_at || !due_at) return { error: "Informe o início e o término." };
  const { data, error } = await db.rpc("publish_service", { d: { ...freight.data,
    company_id: p.data.company_id, modality_id: p.data.modality_id, origin: text(form, "origin"), origin_region_id: text(form, "origin_region_id"), destination: text(form, "destination"), destination_region_id: text(form, "destination_region_id"),
    starts_at, due_at, vehicle_type_id: text(form, "vehicle_type_id") || null, vehicle_id: vehicle, weight_kg: p.data.weight, volume_m3: p.data.volume, unit_price_cents: p.data.price, units, notes: text(form, "notes"),
    stops: text(form, "stops"), distance_km: text(form, "distance_km"), dedicated: form.get("dedicated") === "true", appointment: text(form, "appointment"),
    dress: form.getAll("dress"), dress_note: text(form, "dress_note"), ...places,
  } });
  if (error) return dbError(error);
  revalidatePath("/conta", "layout"); revalidatePath("/admin", "layout");
  redirect(`${account.roles.length ? "/admin" : "/conta"}/servicos/${data}`);
}

const citiesField = z.array(z.object({ id: z.string().regex(/^\d{1,9}$/), areas: z.string().max(500) })).max(20);
/** Uma cidade segue nos campos de sempre. Mais de uma vai como lista. */
function deliveryPlaces(cities: z.infer<typeof citiesField>): { error: string } | { data: Record<string, unknown> } {
  if (!cities.length) return { error: "escolha as cidades das entregas." };
  if (cities.length === 1) return cities[0].areas.trim().length < 3 ? { error: "informe os bairros." } : { data: { destination_region_id: cities[0].id, areas: cities[0].areas } };
  return { data: { delivery_cities: cities.map((c) => ({ region_id: c.id, areas: c.areas.slice(0, 200) })) } };
}
const upper = (s: string) => s[0].toUpperCase() + s.slice(1);

const decimalText = (v: string) => v.trim().replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
const loadsField = z.array(z.object({ cities: citiesField, stops: z.string(), weight: z.string().max(20), price: z.string().max(20), km: z.string().max(20), dedicated: z.boolean(), scheduled: z.boolean(), appointment: z.string().max(500) })).min(1).max(30);
/** Publica várias cargas com a mesma coleta. O banco publica todas ou nenhuma. */
export async function publishLoads(_: FormState, form: FormData): Promise<FormState> {
  if (!(await getAccount())) redirect("/login");
  let raw: unknown;
  try { raw = JSON.parse(text(form, "loads")); } catch { return { error: "Confira as cargas." }; }
  const loads = loadsField.safeParse(raw);
  if (!loads.success) return { error: "Informe de 1 a 30 cargas." };
  const preview = form.get("intent") === "preview", prices: number[] = [], stops: number[] = [], kms: string[] = [], rows: Record<string, unknown>[] = [];
  for (const [i, l] of loads.data.entries()) {
    const at = loads.data.length > 1 ? `Carga ${i + 1}: ` : "", price = moneyField("valor").safeParse(l.price), weight = decimalText(l.weight);
    if (!price.success || price.data <= 0) return { error: `${at}informe o valor.` };
    prices.push(price.data);
    stops.push(/^\d{1,3}$/.test(l.stops) ? +l.stops : 0);
    kms.push(l.km);
    if (preview) continue;
    const places = deliveryPlaces(l.cities);
    if ("error" in places) return { error: at ? at + places.error : upper(places.error) };
    if (!/^\d{1,3}$/.test(l.stops) || +l.stops < 1 || +l.stops > 200) return { error: `${at}informe de 1 a 200 paradas.` };
    if (!/^(\d{1,8}(\.\d{1,2})?)?$/.test(weight)) return { error: `${at}peso inválido.` };
    if (!/^\d{1,5}$/.test(l.km) || +l.km < 1 || +l.km > 10000) return { error: `${at}informe o KM estimado.` };
    if (l.scheduled && l.appointment.trim().length < 3) return { error: `${at}informe o horário de cada parada.` };
    rows.push({ ...places.data, stops: l.stops, weight_kg: weight, unit_price_cents: price.data, distance_km: l.km, dedicated: l.dedicated, appointment: l.scheduled ? l.appointment : "" });
  }
  const db = await createClient(), company_id = text(form, "company_id"), modality_id = text(form, "modality_id"), units = Number(text(form, "units") || "1"), vehicle_type_id = text(form, "vehicle_type_id") || null;
  if (!z.uuid().safeParse(company_id).success || !/^\d+$/.test(modality_id) || !Number.isInteger(units) || units < 1 || units > 60) return { error: "Confira os campos." };
  if (preview) {
    const { data, error } = await db.rpc("quote_loads", { p_company: company_id, p_modality: Number(modality_id), p_vehicle_type: Number(vehicle_type_id) || null, p_region: Number(form.get("origin_region_id")) || null, p_units: units, p_prices: prices, p_stops: stops });
    if (error) return dbError(error);
    const { data: modality } = await db.from("service_modalities").select("unit").eq("id", modality_id).maybeSingle();
    return { quote: { ...data, floors: await floorsFor(form, Number(vehicle_type_id) || null, prices.map((price, i) => ({ km: kms[i], price, times: modality?.unit === "per_stop" ? stops[i] : 1 }))) } };
  }
  const starts_at = bahiaTime(text(form, "starts_at")), due_at = bahiaTime(text(form, "due_at"));
  if (!starts_at || !due_at) return { error: "Informe o início e o término." };
  const freight = freightTerms(form);
  if ("error" in freight) return freight;
  const { data, error } = await db.rpc("publish_loads", { p_common: { ...freight.data, company_id, modality_id, origin: text(form, "origin"), origin_region_id: text(form, "origin_region_id"), starts_at, due_at, vehicle_type_id, units, notes: text(form, "notes"), dress: form.getAll("dress"), dress_note: text(form, "dress_note"), wanted_vehicle: text(form, "wanted_vehicle") }, p_loads: rows });
  if (error) return dbError(error);
  revalidatePath("/conta", "layout"); revalidatePath("/admin", "layout");
  redirect((data as string[]).length === 1 ? `/conta/servicos/${data[0]}` : `/conta/servicos?publicadas=${(data as string[]).length}`);
}

export async function answerOffer(_: FormState, f: FormData) { const yes = f.get("yes") === "true"; return run("answer_offer", { p_service: text(f, "id"), p_interested: yes }, yes ? "Candidatura enviada." : ""); }
export async function chooseProfessional(_: FormState, f: FormData) { return run("choose_professional", { p_service: text(f, "id"), p_professional: text(f, "professional_id") }, ""); }
export async function answerChoice(_: FormState, f: FormData): Promise<FormState> {
  const yes = f.get("yes") === "true";
  if (yes && f.get("contract") === "1" && f.get("agree") !== "1") return { error: "Leia o contrato do serviço e marque que aceita." };
  const state = await run("answer_choice", { p_service: text(f, "id"), p_accept: yes, p_vehicle: text(f, "vehicle_id") || null }, "");
  if (!state.error && !yes && !(await getAccount())?.roles.length) redirect("/conta/ofertas");
  return state;
}
export async function startService(_: FormState, f: FormData) { return run("start_service", { p_service: text(f, "id") }, ""); }
export async function confirmDelivery(_: FormState, f: FormData) { return run("confirm_delivery", { p_service: text(f, "id"), p_rating: Number(f.get("rating")) || null, p_comment: text(f, "comment") }, ""); }
export async function reviewService(_: FormState, f: FormData) { return run("review_service", { p_service: text(f, "id"), p_rating: Number(f.get("rating")) || null, p_comment: text(f, "comment") }, ""); }
export async function cancelService(_: FormState, f: FormData) { return run("cancel_service", { p_service: text(f, "id"), p_reason: text(f, "reason") }, ""); }
export async function leaveService(_: FormState, f: FormData): Promise<FormState> {
  const state = await run("leave_service", { p_service: text(f, "id"), p_reason: text(f, "reason") }, "");
  if (!state.error && !(await getAccount())?.roles.length) redirect("/conta/servicos");
  return state;
}
/** Sinistro ou infração. Os arquivos vão depois, direto do navegador, com o número devolvido aqui. */
export async function reportIncident(f: FormData): Promise<{ id: string; service: string } | { error: string }> {
  if (!(await getAccount())) redirect("/login");
  const service = text(f, "id"), happened_at = bahiaTime(text(f, "happened_at")), amount = text(f, "amount"), value = amount ? moneyField("Valor inválido.").safeParse(amount) : null, injured = text(f, "injured");
  if (!z.uuid().safeParse(service).success) return { error: "Escolha o serviço." };
  if (!text(f, "category")) return { error: "Escolha a categoria." };
  if (!happened_at) return { error: "Informe quando aconteceu." };
  if (value && !(value.success && value.data > 0)) return { error: "Confira o valor em reais." };
  const { data, error } = await (await createClient()).rpc("report_incident", { p_service: service, d: { kind: text(f, "kind"), category: text(f, "category"), happened_at, place: text(f, "place"), injured: injured ? injured === "true" : null, police_report: text(f, "police_report"), fine_number: text(f, "fine_number"), amount_cents: value?.data ?? null, due_on: text(f, "due_on"), description: text(f, "description") } });
  if (error) return { error: dbError(error).error! };
  revalidatePath("/conta", "layout"); revalidatePath("/admin", "layout");
  return { id: data as string, service };
}
export async function attachIncidentFile(id: string, path: string): Promise<FormState> { return run("attach_occurrence_file", { p_occurrence: id, p_path: path }, "Enviado."); }
export async function reportOccurrence(_: FormState, f: FormData) { return run("report_occurrence", { p_service: text(f, "id"), p_severity: z.enum(["low", "medium", "high"]).catch("medium").parse(f.get("severity")), p_description: text(f, "description") }, "Ocorrência registrada."); }
export async function resolveOccurrence(_: FormState, f: FormData) { return run("resolve_occurrence", { p_id: text(f, "id"), p_resolution: text(f, "resolution") }, ""); }
export async function submitInvoice(service: string, number: string, amount: string, path: string): Promise<FormState> {
  const cents = toCents(amount);
  if (!cents) return { error: "Informe o valor da nota." };
  return run("submit_invoice", { p_service: service, p_number: number, p_amount: cents, p_path: path }, "Nota enviada. O financeiro vai conferir.");
}
export async function recordClientInvoice(deposit: string, number: string, path: string): Promise<FormState> {
  return run("record_client_invoice", { p_transaction: deposit, p_number: number, p_path: path }, "Nota anexada. A empresa foi avisada.");
}
export async function reviewInvoice(_: FormState, f: FormData) { return run("review_invoice", { p_id: text(f, "id"), p_approve: f.get("approve") === "true", p_note: text(f, "note") }, "Nota conferida."); }
export async function releasePayment(_: FormState, f: FormData) { return run("release_payment", { p_service: text(f, "id") }, ""); }
export async function setLoadDocs(_: FormState, f: FormData) { return run("set_load_docs", { p_service: text(f, "id"), d: { toll_voucher: text(f, "toll_voucher"), insurer: text(f, "insurer"), policy: text(f, "policy") } }, "Dados salvos."); }
export async function proposePrice(_: FormState, f: FormData): Promise<FormState> {
  const price = moneyField("Informe o valor.").safeParse(text(f, "price"));
  if (!price.success) return { error: firstError(price.error) };
  return run("propose_price", { p_service: text(f, "id"), p_unit_price_cents: price.data, p_reason: text(f, "reason") }, "Proposta enviada.");
}
export async function answerProposal(_: FormState, f: FormData) { return run("answer_proposal", { p_id: text(f, "proposal"), p_accept: f.get("yes") === "true" }, ""); }
export async function setFavorite(_: FormState, f: FormData) { return run("set_favorite", { p_professional: text(f, "professional_id"), p_on: f.get("on") === "true" }, ""); }
