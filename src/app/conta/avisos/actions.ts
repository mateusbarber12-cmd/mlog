"use server";
import { createClient } from "@/lib/supabase/server";

export async function markRead() {
  const { error } = await (await createClient()).rpc("read_notifications");
  if (error) console.error("avisos", error.code);
}
