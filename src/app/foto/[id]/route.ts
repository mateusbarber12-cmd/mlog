import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/** Entrega a foto só para quem pode ver. A permissão é conferida no banco. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data } = z.uuid().safeParse(id).success ? await (await createClient()).rpc("professional_photo", { p_id: id }) : { data: null };
  if (!data) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(data, "base64")), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" } });
}
