import Link from "next/link";
import { Card } from "@/components/fields";
import { Stars } from "@/components/stars";
import { levelOf, levels } from "@/lib/levels";
import { dateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../access";

type Reviews = { points: number; days: number; trips: number; rating: number | null; reviews: number; list: { id: string; code: number; modality: string; rating: number; comment: string | null; at: string }[] };

/** Pontos e avaliações da própria pessoa. A regra está em private.points, no banco. */
export default async function Page() {
  await requireMember("professional");
  const { data, error } = await (await createClient()).rpc("my_reviews");
  if (error) throw error;
  const r = data as Reviews, level = levelOf(r.points);
  return (
    <>
      <h1 className="text-3xl">Seus pontos</h1>
      <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">{([["Pontos", r.points], ["Nota média", r.rating ? Number(r.rating).toLocaleString("pt-BR") : "Sem nota"], ["Diárias feitas", r.days], ["Viagens e cargas", r.trips]] as const).map(([k, v]) => <div key={k} className="flex flex-col-reverse justify-end bg-white p-4"><dt className="text-sm text-muted">{k}</dt><dd className="text-2xl font-semibold tabular-nums">{v}</dd></div>)}</dl>
      <Card title={`Seu nível: ${level.name}`} intro={level.next ? `Faltam ${level.next.from - r.points} pontos para ${level.next.name}.` : "Você chegou ao nível mais alto."}>
        <div role="progressbar" aria-label="Progresso para o próximo nível" aria-valuenow={level.progress} aria-valuemin={0} aria-valuemax={100} className="h-3 overflow-hidden rounded-full bg-[#ececec]"><div className="h-full rounded-full bg-brand" style={{ width: `${level.progress}%` }} /></div>
        <ol className="mt-4 grid gap-2 sm:grid-cols-4">{levels.map((l) => <li key={l.name} aria-current={l.name === level.name ? "step" : undefined} className="rounded-2xl border border-line p-3 aria-[current=step]:border-brand aria-[current=step]:bg-peach"><span className="block font-semibold">{l.name}</span><span className="text-sm text-muted">{l.from ? `A partir de ${l.from} pontos` : "Começo"}</span></li>)}</ol>
        <p className="mt-3 text-sm text-muted">As empresas veem o seu nível quando você se candidata.</p>
      </Card>
      <Card title="Como ganhar pontos" intro="Entre os candidatos de uma oferta, quem tem mais pontos aparece primeiro para a empresa. A escolha é sempre dela.">
        <ul className="grid gap-2">{[["Serviço concluído", "+10"], ["Nota 5", "+10"], ["Nota 4", "+5"], ["Nota 3", "0"], ["Nota 2", "-5"], ["Nota 1", "-10"]].map(([k, v]) => <li key={k} className="flex justify-between border-b border-line pb-2"><span>{k}</span><strong className="tabular-nums">{v}</strong></li>)}</ul>
      </Card>
      <h2 className="mt-9 text-2xl">Avaliações recebidas</h2>
      {r.list.length === 0 && <p className="mt-3 bg-white p-6 text-muted">Nenhuma avaliação ainda. A empresa avalia quando o serviço termina.</p>}
      <ul className="mt-3 grid gap-3">{r.list.map((x) => <li key={x.id} className="bg-white p-5"><Stars value={x.rating} />{x.comment && <p className="mt-2 break-words">{x.comment}</p>}<p className="mt-2 text-sm text-muted"><Link href={`/conta/servicos/${x.id}`} className="underline">Serviço nº {x.code}</Link>, {x.modality}, {dateTime(x.at)}</p></li>)}</ul>
    </>
  );
}
