import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const secret = () => process.env.PARTNER_WEBHOOK_KEY!;
export const mac = (text: string) => createHmac("sha256", secret()).update(text).digest("hex");
/** Pedido assinado ao banco. Sem `db`, vai sem usuário: a assinatura é a autorização. */
export async function signed(provider: string, name: string, body: Record<string, unknown>, db?: SupabaseClient) {
  const p_body = JSON.stringify({ ...body, provider, sent_at: new Date().toISOString() });
  db ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data, error } = await db.rpc(name, { p_body, p_signature: mac(p_body) });
  if (error) throw new Error(`${name} ${error.code}`);
  return data;
}

const sealKey = () => createHmac("sha256", secret()).update("asaas-chave").digest();
export function seal(text: string) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", sealKey(), iv), body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
}
export function unseal(text: string) {
  const b = Buffer.from(text, "base64"), d = createDecipheriv("aes-256-gcm", sealKey(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}
