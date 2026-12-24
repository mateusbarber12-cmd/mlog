import { redirect } from "next/navigation";
import { getAccount } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Confere a permissão, registra a abertura pela equipe e entrega um link de 60 segundos. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const account = await getAccount();
  if (!account?.active) redirect("/login");
  if (account.roles.length && !account.verified) redirect("/verificar");
  const { id } = await params;
  const db = await createClient();
  const { data: path, error } = await db.rpc("open_document", { p_id: id });
  const signed = error ? null : await db.storage.from("documents").createSignedUrl(path, 60);
  if (!signed?.data) return new Response("Documento não encontrado.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  redirect(signed.data.signedUrl);
}
