import { z } from "zod";
import { serviceContractPdf } from "@/lib/contract-pdf";
import type { ServiceContract } from "@/lib/service-contract";
import { createClient } from "@/lib/supabase/server";

/** Contrato do serviço em PDF. O banco só devolve para as partes do serviço e para a equipe. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new Response("Não encontrado", { status: 404 });
  const { data, error } = await (await createClient()).rpc("service_contract", { p_service: id });
  if (error) console.error("service_contract", error.code);
  if (error || !data) return new Response("Não encontrado", { status: 404 });
  const c = data as ServiceContract;
  return new Response(new Uint8Array(serviceContractPdf(c)), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="contrato-servico-${c.code}.pdf"`, "cache-control": "private, no-store" } });
}
