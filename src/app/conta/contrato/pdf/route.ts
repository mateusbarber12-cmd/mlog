import { z } from "zod";
import { contractPdf } from "@/lib/contract-pdf";
import { contractsOf, partyAddress, type PartyAddress } from "@/lib/contract-party";
import { cnpj, cpf } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../../access";

/** Contrato em PDF. Com `aceite`, traz a versão aceita e o registro de quem aceitou. */
export async function GET(req: Request) {
  const { companyId, professionalId } = await requireMember(), params = new URL(req.url).searchParams, id = params.get("aceite"), db = await createClient();
  if (id && !z.uuid().safeParse(id).success) return new Response("Não encontrado", { status: 404 });
  const query = id ? await db.from("contract_acceptances").select("*, contract_versions(number, title, body)").eq(companyId ? "company_id" : "professional_id", (companyId ?? professionalId)!).eq("id", id).maybeSingle() : null;
  const kinds = companyId ? [] : contractsOf((await db.from("professionals").select("kinds").eq("id", professionalId!).single()).data?.kinds ?? []), audience = companyId ? "company" : kinds.find((k) => k === params.get("tipo")) ?? kinds[0];
  const v = query ? query.data?.contract_versions : (await db.from("contract_versions").select("number, title, body").eq("audience", audience).not("published_at", "is", null).order("number", { ascending: false }).limit(1).maybeSingle()).data;
  if (!v) return new Response("Não encontrado", { status: 404 });
  const party = id ? undefined : companyId
    ? await db.from("companies").select("name:legal_name, document:cnpj, street, street_number, district, city, state").eq("id", companyId).single()
    : await db.from("professionals").select("name:full_name, document:business_cnpj, cpf, city, state").eq("id", professionalId!).single();
  if (party?.error) throw party.error;
  const p = party?.data as ({ name: string; document: string | null; cpf?: string } & PartyAddress) | undefined;
  const who = p && `${companyId ? "Contratante" : "Profissional"}: ${p.name}, ${p.document ? `CNPJ ${cnpj(p.document)}` : `CPF ${cpf(p.cpf!)}`}${partyAddress(p)}. Documento ainda sem registro de aceite.`;
  return new Response(new Uint8Array(contractPdf(v, query?.data, who)), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="contrato-mlog-v${v.number}.pdf"`, "cache-control": "private, no-store" } });
}
