import type { Metadata } from "next";
import { Card, Input, Select } from "@/components/fields";
import { dbError } from "@/lib/db-errors";
import { money } from "@/lib/format";
import { toCents } from "@/lib/parse";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../access";

export const metadata: Metadata = { title: "Simular custo" };
type Quote = { professional_cents: number; fee_cents: number; total_cents: number; minimum_cents: number | null; below_minimum: boolean; fee_rule: { percent_bp: number } };
const units = { per_day: ["dia", "dias"], per_service: ["serviço", "serviços"], per_stop: ["entrega", "entregas"] } as const;

/** Conta feita pelo banco, com a mesma regra de taxa usada na publicação. Não publica nem reserva nada. */
export default async function Page({ searchParams }: { searchParams: Promise<{ tipo?: string; valor?: string; quantidade?: string }> }) {
  const q = await searchParams, { companyId } = await requireMember("company"), db = await createClient();
  const { data: kinds, error } = await db.from("service_modalities").select("id, name, unit").eq("active", true).order("id");
  if (error) throw error;
  const kind = kinds.find((k) => String(k.id) === q.tipo), price = toCents(q.valor ?? ""), n = /^\d{1,3}$/.test(q.quantidade ?? "") ? Number(q.quantidade) : 0;
  const asked = q.valor !== undefined, valid = !!kind && !!price && price <= 100_000_000 && n > 0;
  const r = valid ? await db.rpc("quote_service", { p_modality: kind.id, p_unit_price_cents: price, p_units: n, p_company: companyId }) : null;
  const quote = r?.data as Quote | null | undefined, problem = r?.error ? dbError(r.error)?.error : asked && !valid ? "Confira o tipo, o valor e a quantidade." : null;
  const [one, many] = units[(kind?.unit ?? "per_day") as keyof typeof units];
  return (
    <>
      <h1 className="text-3xl">Simular custo</h1>
      <p className="mt-2 max-w-2xl text-muted">Veja quanto o profissional recebe, a taxa da Mlog e o total. Nada é publicado nem cobrado.</p>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="O que você precisa"><form className="grid gap-4"><Select name="tipo" label="Tipo de serviço" required defaultValue={q.tipo} options={kinds.map((k) => ({ value: k.id, label: k.name }))} />
          <Input name="valor" label="Valor por dia, serviço ou entrega (R$)" inputMode="decimal" required defaultValue={q.valor} placeholder="200,00" />
          <Input name="quantidade" label="Quantidade" type="number" min={1} max={999} required defaultValue={q.quantidade ?? "1"} hint="Dias, serviços ou entregas, conforme o tipo." />
          <button className="btn-main">Calcular</button></form></Card>
        <Card title="Resultado">{problem ? <p role="alert">{problem}</p> : !quote ? <p className="text-muted">Preencha ao lado e toque em Calcular.</p> : (
          <div role="status"><p className="text-muted">{kind!.name}, {n} {n === 1 ? one : many}</p>
            <dl className="mt-4 grid gap-3">{[["O profissional recebe", quote.professional_cents], ["Taxa da Mlog", quote.fee_cents]].map(([l, v]) => <div key={l} className="flex justify-between gap-4"><dt>{l}</dt><dd className="font-semibold tabular-nums">{money(v as number)}</dd></div>)}
              <div className="flex items-baseline justify-between gap-4 border-t border-[#e3e8ee] pt-3"><dt className="font-semibold">Total para a empresa</dt><dd className="text-2xl font-semibold tabular-nums">{money(quote.total_cents)}</dd></div></dl>
            {quote.below_minimum && <p className="mt-4 rounded-2xl bg-peach p-4">O valor está abaixo do mínimo de {money(quote.minimum_cents!)}. Para publicar, aumente o valor.</p>}
            <p className="mt-4 text-sm text-muted">Simulação com a taxa de hoje. O valor final aparece antes de publicar.</p></div>)}</Card>
      </div>
    </>
  );
}
