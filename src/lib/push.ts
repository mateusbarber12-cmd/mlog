import "server-only";
import { createClient } from "@supabase/supabase-js";
import { sendNotification } from "web-push";

type Item = { item: number; device: string; endpoint: string; p256dh: string; auth: string; title: string; body: string | null; path: string };

/** Envia as notificações da fila. Devolve quantas foram aceitas, ou null quando não há chaves configuradas. */
export async function flushPush(): Promise<number | null> {
  const { PUSH_KEY: key, VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, NEXT_PUBLIC_SITE_URL: site } = process.env;
  if (!key || !publicKey || !privateKey) return null;
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data, error } = await db.rpc("claim_push", { p_key: key });
  if (error) throw new Error(`claim_push ${error.code}`);
  const list = data as Item[], sent = new Set<number>(), gone = new Set<string>();
  const subject = site?.startsWith("https://") ? site : "https://mlogsolucoes.com.br";
  await Promise.all(list.map(async (x) => {
    try {
      await sendNotification({ endpoint: x.endpoint, keys: { p256dh: x.p256dh, auth: x.auth } }, JSON.stringify({ title: x.title, body: x.body?.slice(0, 500), path: x.path, tag: `mlog-${x.item}` }),
        { vapidDetails: { subject, publicKey, privateKey }, TTL: 6 * 3600, urgency: "high", timeout: 10_000 });
      sent.add(x.item);
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) gone.add(x.device); // aplicativo removido ou permissão retirada
      else console.error("push", status ?? "sem resposta");
    }
  }));
  if (sent.size || gone.size) {
    const done = await db.rpc("finish_push", { p_key: key, p_items: [...sent], p_gone: [...gone] });
    if (done.error) throw new Error(`finish_push ${done.error.code}`);
  }
  return sent.size;
}
