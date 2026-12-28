import { lessonsFor } from "@/lib/onboarding";
import { createClient } from "@/lib/supabase/server";
import { contractsOf } from "@/lib/contract-party";
import { requireMember } from "./access";

/** Situação de entrada do profissional: contrato e integração. */
export async function loadStart() {
  const { professionalId } = await requireMember("professional"), db = await createClient(), id = professionalId!;
  const [me, contract, accepted, rows, photo] = await Promise.all([
    db.from("professionals").select("full_name, status, kinds").eq("id", id).single(),
    db.from("contract_versions").select("id, audience").in("audience", ["professional", "carrier"]).not("published_at", "is", null).order("number", { ascending: false }),
    db.from("contract_acceptances").select("version_id").eq("professional_id", id), db.from("onboarding_lessons").select("lesson").eq("professional_id", id), db.rpc("professional_photo_version", { p_id: id })]);
  for (const x of [me, contract, accepted, rows, photo]) if (x.error) throw x.error;
  const p = me.data!, current = contractsOf(p.kinds).map((a) => contract.data!.find((v) => v.audience === a)).filter((v) => !!v), unsigned = current.some((v) => !accepted.data!.some((a) => a.version_id === v.id));
  return { id, photo: photo.data as number | null, name: p.full_name as string, status: p.status as string, kinds: p.kinds as string[], lessons: lessonsFor(p.kinds), done: new Set(rows.data!.map((r) => r.lesson as string)), published: current.length > 0, unsigned,
    /** Primeira entrada: o contrato vem antes do resto. Versões novas só geram lembrete, para não travar quem tem serviço em andamento. */
    mustRead: unsigned && accepted.data!.length === 0 && (p.status === "pending" || p.status === "approved") };
}
