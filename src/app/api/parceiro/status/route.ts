/** Confere a chave do Asaas de teste. Só responde fora da produção e não devolve dados da conta. */
export async function GET() {
  if (process.env.VERCEL_ENV === "production") return new Response(null, { status: 404 });
  const key = process.env.ASAAS_API_KEY;
  if (!key?.startsWith("$aact_hmlg_")) return Response.json({ ok: false, reason: key ? "formato" : "sem chave" });
  const r = await fetch("https://api-sandbox.asaas.com/v3/finance/balance", { headers: { access_token: key, "User-Agent": "Mlog" }, cache: "no-store" });
  const body = await r.json().catch(() => null);
  return Response.json({ ok: r.ok, status: r.status, reason: body?.errors?.[0]?.code ?? null });
}
