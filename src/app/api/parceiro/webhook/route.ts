import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { partner } from "@/lib/partner";

/** Avisos do parceiro financeiro. Fica fechado enquanto não houver parceiro e chave configurados. */
export async function POST(request: Request) {
  const p = partner(), key = process.env.PARTNER_WEBHOOK_KEY;
  if (!p || !key) return Response.json({ error: "Nenhum parceiro financeiro configurado." }, { status: 503 });
  const raw = await request.text();
  if (raw.length > 100_000) return Response.json({ error: "Aviso muito grande." }, { status: 413 });
  const event = await p.readWebhook(raw, request.headers);
  if (!event) return Response.json({ error: "Assinatura inválida." }, { status: 401 });
  const body = JSON.stringify({ ...event, provider: p.name, sent_at: new Date().toISOString() });
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { error } = await db.rpc("receive_partner_event", { p_body: body, p_signature: createHmac("sha256", key).update(body).digest("hex") });
  // Com erro 500 o parceiro envia de novo. O aviso repetido não gera lançamento duplicado.
  if (error) { console.error("webhook parceiro", error.code); return Response.json({ error: "Tente de novo." }, { status: 500 }); }
  return Response.json({ ok: true });
}
