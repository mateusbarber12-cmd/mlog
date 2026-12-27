import { flushPush } from "@/lib/push";

export const maxDuration = 30;

/** O banco chama este endereço quando há notificação na fila. Não recebe nem devolve dados. */
export async function POST() {
  try {
    return (await flushPush()) === null ? Response.json({ error: "Notificações não configuradas." }, { status: 503 }) : Response.json({ ok: true });
  } catch (e) {
    console.error("notificacoes", (e as Error).message);
    return Response.json({ error: "Tente de novo." }, { status: 500 });
  }
}
