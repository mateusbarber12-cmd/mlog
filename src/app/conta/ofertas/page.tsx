import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { priceText, route, type ServiceCard } from "@/components/service-parts";
import { APP_NAME } from "@/lib/brand";
import { dateTime, money } from "@/lib/format";
import { answerOffer } from "@/lib/service-actions";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../access";

export default async function Page() {
  const { professionalId } = await requireMember("professional");
  const db = await createClient();
  const [offers, me] = await Promise.all([db.rpc("my_offers"), db.from("professionals").select("status").eq("id", professionalId!).single()]);
  for (const x of [offers, me]) if (x.error) throw x.error;
  const rows = offers.data as ServiceCard[];
  return (
    <>
      <h1 className="text-3xl">Ofertas no {APP_NAME}</h1>
      <p className="mt-2 text-lg">Aparecem aqui os serviços das suas cidades que combinam com seu cadastro.</p>
      {rows.length === 0 && <p className="mt-4 bg-white p-8 text-center">{me.data!.status === "approved" ? "Nenhuma oferta agora. " : "As ofertas aparecem quando seu cadastro for aprovado. "}<Link href="/conta" className="underline">Ver cadastro e cidades</Link></p>}
      <ul className="mt-4 grid gap-4 md:grid-cols-2">
        {rows.map((s) => (
          <li key={s.id} className="flex flex-col bg-white p-5">
            <p className="text-3xl font-bold tabular-nums">{money(s.value_cents)}</p><p className="text-muted">{priceText(s)}</p>
            <h2 className="mt-3 text-xl">{route(s)}</h2>
            <p className="mt-1">{s.modality}, para {s.company}</p>
            <dl className="mt-3 grid gap-1 [&>div]:flex [&>div]:gap-2 [&_dt]:shrink-0 [&_dt]:text-muted">
              <div><dt>Início</dt><dd>{dateTime(s.starts_at)}</dd></div><div><dt>Término</dt><dd>{dateTime(s.due_at)}</dd></div><div><dt>{s.unit === "per_day" ? "Local" : "Coleta"}</dt><dd>{s.origin}</dd></div>
              {s.destination && <div><dt>Entrega</dt><dd>{s.destination}</dd></div>}{s.vehicle_type && <div><dt>Veículo</dt><dd>{s.vehicle_type}</dd></div>}{s.weight_kg && <div><dt>Peso</dt><dd>{Number(s.weight_kg).toLocaleString("pt-BR")} kg</dd></div>}
            </dl>
            {s.notes && <p className="mt-2 whitespace-pre-line break-words">{s.notes}</p>}
            <div className="mt-auto flex flex-wrap gap-3 pt-2">
              {s.application === "applied" ? <p className="mt-4 flex min-h-12 items-center font-semibold">Você se candidatou</p> : <ActionForm action={answerOffer} button="Quero este serviço" className="hidden"><input type="hidden" name="id" value={s.id} /><input type="hidden" name="yes" value="true" /></ActionForm>}
              <ActionForm action={answerOffer} button={s.application === "applied" ? "Retirar candidatura" : "Não tenho interesse"} className="hidden"><input type="hidden" name="id" value={s.id} /><input type="hidden" name="yes" value="false" /></ActionForm>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
