"use server";
import { cookies } from "next/headers";
import { after } from "next/server";
import { dbError } from "./db-errors";
import type { FormState } from "./parse";
import { flushPush } from "./push";
import { createClient } from "./supabase/server";

export const publicPushKey = async () => process.env.VAPID_PUBLIC_KEY ?? null;

/** Liga este aparelho à conta que está aberta. O identificador fica em cookie para ser desligado ao sair. */
export async function savePush(endpoint: string, p256dh: string, auth: string): Promise<FormState> {
  const { data, error } = await (await createClient()).rpc("save_push", { p_endpoint: String(endpoint), p_p256dh: String(p256dh), p_auth: String(auth) });
  if (error) return dbError(error);
  (await cookies()).set("aparelho", data, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 31536000 });
  return { ok: "Notificações ligadas." };
}
/** Usado ao desligar e ao sair da conta. */
export async function removePush(): Promise<FormState> {
  const jar = await cookies(), id = jar.get("aparelho")?.value;
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) return { ok: "Notificações desligadas." };
  const { error } = await (await createClient()).rpc("remove_push", { p_id: id });
  if (error) return dbError(error);
  jar.delete("aparelho");
  return { ok: "Notificações desligadas." };
}
export async function testPush(): Promise<FormState> {
  const { error } = await (await createClient()).rpc("test_push");
  if (error) return dbError(error);
  after(async () => { await new Promise((r) => setTimeout(r, 6500)); await flushPush().catch((e) => console.error("teste", e.message)); });
  return { ok: "Bloqueie a tela agora. A notificação chega em alguns segundos." };
}
