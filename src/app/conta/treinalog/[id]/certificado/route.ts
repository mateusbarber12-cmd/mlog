import { certificatePdf } from "@/lib/certificate-pdf";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../../../access";
import { loadCourses } from "../../load";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { professionalId } = await requireMember("professional"), c = (await loadCourses()).find((d) => d.course === id);
  if (!c) return new Response("Não encontrado", { status: 404 });
  const { data, error } = await (await createClient()).from("professionals").select("full_name").eq("id", professionalId!).single();
  if (error) throw error;
  return new Response(new Uint8Array(certificatePdf({ name: data.full_name, ...c })), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="certificado-${id}.pdf"`, "cache-control": "private, no-store" } });
}
