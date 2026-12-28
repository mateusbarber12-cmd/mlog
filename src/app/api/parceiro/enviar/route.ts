import { syncPartner } from "@/lib/partner";

export const maxDuration = 60;

/** O banco chama este endereço quando há operação na fila do parceiro. Não recebe nem devolve dados. */
export async function POST() {
  try {
    return (await syncPartner()) === null ? Response.json({ error: "Nenhum parceiro financeiro configurado." }, { status: 503 }) : Response.json({ ok: true });
  } catch (e) {
    console.error("parceiro", (e as Error).message);
    return Response.json({ error: "Tente de novo." }, { status: 500 });
  }
}
