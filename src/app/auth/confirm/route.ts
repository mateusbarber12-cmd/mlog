import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Destino dos links de confirmação, convite e recuperação de senha. */
export async function GET(request: NextRequest) {
  const token_hash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  if (token_hash && (type === "recovery" || type === "invite" || type === "email")) {
    const { error } = await (await createClient()).auth.verifyOtp({ token_hash, type });
    if (!error) redirect(type === "email" ? "/conta" : "/nova-senha");
  }
  redirect("/login?erro=link");
}
