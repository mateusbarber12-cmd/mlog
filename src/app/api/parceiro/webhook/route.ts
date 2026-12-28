import { applyOutcome, validToken } from "@/lib/partner";
import { LIVE, outcomeOf, ready, TEST } from "@/lib/partner/asaas";

/** Avisos do Asaas. O aviso só diz o que conferir: valor e situação são lidos de novo direto no Asaas. */
export async function POST(request: Request) {
  const p = new URL(request.url).searchParams.get("ambiente") === "real" ? LIVE : TEST;
  if (!(await ready(p))) return Response.json({ error: "Nenhum parceiro financeiro configurado." }, { status: 503 });
  if (!validToken(p, request.headers.get("asaas-access-token"))) return Response.json({ error: "Não autorizado." }, { status: 401 });
  const raw = await request.text();
  if (raw.length > 100_000) return Response.json({ error: "Aviso muito grande." }, { status: 413 });
  let body: { payment?: { id?: string }; transfer?: { id?: string } };
  try { body = JSON.parse(raw); } catch { return Response.json({ error: "Aviso inválido." }, { status: 400 }); }
  const kind = body?.payment?.id ? "payment" : "transfer", id = body?.payment?.id ?? body?.transfer?.id;
  if (typeof id !== "string") return Response.json({ ok: true });
  try {
    const result = await outcomeOf(p, kind, id);
    if (result) await applyOutcome(p, result);
    return Response.json({ ok: true });
  } catch (e) {
    // Com erro 500 o Asaas envia de novo. O aviso repetido não gera lançamento duplicado.
    console.error("webhook parceiro", (e as Error).message);
    return Response.json({ error: "Tente de novo." }, { status: 500 });
  }
}
