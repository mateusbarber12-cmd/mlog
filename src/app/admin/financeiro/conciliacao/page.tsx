import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Card, Input } from "@/components/fields";
import { kindNames } from "@/components/statement";
import { requireStaff } from "@/lib/auth";
import { dateTime, day, money } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { explainLine, importStatement, matchLine } from "../actions";

type Open = { id: string; transaction_id: string; seq: number; kind: string; who: string | null; paid_on: string; reference: string | null; cents: number };
type Line = { id: number; occurred_on: string; description: string | null; amount_cents: number; note: string | null; payments: { ledger_transactions: { id: string; seq: number; kind: string } } | null };
const signed = (c: number) => `${c < 0 ? "- " : "+ "}${money(Math.abs(c))}`;
const name = (p: Open) => `${kindNames[p.kind]}${p.who ? `, ${p.who}` : ""}, ${day(p.paid_on)}`;

export default async function Page() {
  await requireStaff("admin", "finance");
  const db = await createClient(), fields = "id, occurred_on, description, amount_cents, note, payments(ledger_transactions(id, seq, kind))";
  const [open, pending, done, imports] = await Promise.all([
    db.rpc("unmatched_payments"),
    db.from("reconciliation_items").select(fields, { count: "exact" }).is("payment_id", null).is("note", null).order("occurred_on").order("id").limit(50),
    db.from("reconciliation_items").select(fields).or("payment_id.not.is.null,note.not.is.null").order("occurred_on", { ascending: false }).order("id", { ascending: false }).limit(30),
    db.from("reconciliations").select("id, file_name, period_from, period_to, created_at").order("created_at", { ascending: false }).limit(5),
  ]);
  for (const x of [open, pending, done, imports]) if (x.error) throw x.error;
  const records = open.data as Open[], lines = pending.data as unknown as Line[], checked = done.data as unknown as Line[];
  return (
    <>
      <h1 className="text-3xl">Conciliação</h1>
      <p className="mt-2 max-w-3xl">Compara o extrato do banco com depósitos, devoluções e repasses registrados aqui.</p>
      <Card title="Importar extrato do banco" intro="Aceita OFX ou CSV com data, descrição e valor, até 2 MB. Valores iguais com até 3 dias de diferença são ligados sozinhos quando só existe uma opção.">
        <ActionForm action={importStatement} button="Importar" resetOnOk className="max-w-md"><label className="label" htmlFor="file">Arquivo</label><input id="file" name="file" type="file" accept=".ofx,.csv,.txt" required className="field py-2" /></ActionForm>
        {imports.data!.length > 0 && <><h3 className="mt-6 font-semibold">Últimos arquivos</h3><ul>{imports.data!.map((i) => <li key={i.id} className="break-words py-1">{i.file_name}: {day(i.period_from)} a {day(i.period_to)}, importado em {dateTime(i.created_at)}</li>)}</ul></>}
      </Card>
      <Card title={`No banco, sem registro (${pending.count})`} intro="Ligue ao registro certo ou explique a linha. Se for um depósito novo, registre primeiro no crédito da empresa.">
        {lines.length === 0 && <p className="text-muted">Nenhuma pendência.</p>}
        <ul className="divide-y divide-line">{lines.map((l) => {
          const options = records.filter((p) => p.cents === l.amount_cents);
          return (
            <li key={l.id} className="py-5"><p className="flex justify-between gap-4 font-semibold"><span className="min-w-0 break-words">{day(l.occurred_on)}, {l.description || "Sem descrição"}</span><span className="shrink-0 tabular-nums">{signed(l.amount_cents)}</span></p>
              <div className="mt-3 grid gap-6 lg:grid-cols-2">
                {options.length > 0 && <ActionForm action={matchLine} button="Ligar" className="grid"><input type="hidden" name="item" value={l.id} /><label className="label" htmlFor={`p-${l.id}`}>Registro com o mesmo valor</label><select id={`p-${l.id}`} name="payment" className="field" required>{options.length > 1 && <option value="">Escolha</option>}{options.map((p) => <option key={p.id} value={p.id}>{name(p)}</option>)}</select></ActionForm>}
                <ActionForm action={explainLine} button="Salvar explicação" className="grid"><input type="hidden" name="item" value={l.id} /><Input id={`n-${l.id}`} name="note" label="Explicação, como tarifa do banco" required minLength={5} maxLength={500} /></ActionForm>
              </div></li>);
        })}</ul>
        {pending.count! > lines.length && <p className="mt-3 text-muted">Mostrando as 50 mais antigas.</p>}
      </Card>
      <Card title={`Registrado, sem linha no banco (${records.length})`} intro="Confira se o extrato do período já foi importado ou se o registro está errado.">
        {records.length === 0 && <p className="text-muted">Nenhuma pendência.</p>}
        <ul className="divide-y divide-line">{records.slice(0, 50).map((p) => <li key={p.id} className="flex flex-wrap justify-between gap-x-4 py-1"><Link href={`/admin/financeiro/lancamento/${p.transaction_id}`} className="inline-flex min-h-11 items-center underline">{name(p)}</Link><span className="self-center tabular-nums">{signed(p.cents)}</span></li>)}</ul>
        {records.length > 50 && <p className="mt-3 text-muted">Mostrando os 50 mais recentes.</p>}
      </Card>
      {checked.length > 0 && <Card title="Conferidos" intro="As 30 linhas mais recentes.">
        <ul className="divide-y divide-line">{checked.map((l) => { const t = l.payments?.ledger_transactions; return (
          <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-6 py-3"><div className="min-w-0"><p className="break-words">{day(l.occurred_on)}, {l.description || "Sem descrição"}, <strong className="tabular-nums">{signed(l.amount_cents)}</strong></p>
            <p className="break-words text-sm text-muted">{t ? <Link className="underline" href={`/admin/financeiro/lancamento/${t.id}`}>{kindNames[t.kind]}, lançamento nº {t.seq}</Link> : l.note}</p></div>
            <ActionForm action={matchLine} button="Desfazer" className="hidden"><input type="hidden" name="item" value={l.id} /><input type="hidden" name="undo" value="1" /></ActionForm></li>); })}</ul></Card>}
    </>
  );
}
