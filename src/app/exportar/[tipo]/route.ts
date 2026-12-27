import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { kindNames, kindsByView, walletGroups, statusNames, type Data, type View } from "@/components/statement";
import { getAccount } from "@/lib/auth";
import { toExcel, toPdf, type Column, type Doc } from "@/lib/export-file";
import { dateTime, day, period } from "@/lib/format";
import { groupNames, loadReport, summary } from "@/lib/report";
import { createClient } from "@/lib/supabase/server";

const MAX = 5000;
const fail = (text: string, status: number) => new Response(text, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
const cash = (title: string): Column => ({ title, type: "money" });

/** Exporta o mesmo que a tela mostra. O banco confere de novo quem pode ver. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ tipo: string }> }) {
  const account = await getAccount();
  if (!account?.active) redirect("/login");
  if (account.roles.length && !account.verified) redirect("/verificar");
  const { tipo } = await params, q = request.nextUrl.searchParams, format = q.get("formato") === "pdf" ? "pdf" : "xlsx";
  const finance = account.roles.some((r) => r !== "operations"), dates = { de: q.get("de"), ate: q.get("ate") };
  const db = await createClient();
  let doc: Doc, from: string, to: string;

  if (tipo === "extrato") {
    ({ from, to } = period(dates, 30));
    const view = z.enum(["mlog", "company", "professional"]).safeParse(q.get("visao")).data as View | undefined, id = q.get("id") || null;
    if (!view || (view === "mlog") !== (id === null) || (id && !z.uuid().safeParse(id).success)) return fail("Extrato não encontrado.", 404);
    const kind = kindsByView[view].includes(q.get("tipo") ?? "") ? q.get("tipo") : null;
    const { data, error } = await db.rpc("statement", { p_view: view, p_id: id, p_from: from, p_to: to, p_kind: kind, p_page: 1, p_size: MAX });
    if (error) return error.code === "42501" ? fail("Extrato não encontrado.", 404) : (console.error("exportar", error.code), fail("Não foi possível gerar o arquivo.", 500));
    const d = data as Data;
    if (d.count > MAX) return fail("São mais de 5.000 movimentações. Escolha um período menor.", 422);
    const owner = view === "mlog" ? null : view === "company" ? (await db.from("companies").select("legal_name").eq("id", id!).maybeSingle()).data?.legal_name : (await db.from("professionals").select("full_name").eq("id", id!).maybeSingle()).data?.full_name;
    const pro = view === "professional", bank = view === "mlog";
    const columns: Column[] = [{ title: "Data", width: 18 }, { title: "Nº", type: "number", width: 8 }, { title: "Movimentação", width: 34 }, { title: "Tipo", width: 20, excelOnly: true }, { title: "Serviço", width: 13 }, ...(view === "company" ? [] : [{ title: "Empresa" }]),
      ...(pro ? [] : [{ title: "Profissional" }, cash("Valor bruto"), cash("Taxa MLOG")]), cash("Valor prestador"), cash(bank ? "Entrada" : "Crédito"), cash(bank ? "Saída" : "Débito"), cash("Saldo"), { title: "Situação", width: 18 }];
    doc = { title: owner ? `Extrato de ${owner}` : "Extrato geral", subtitle: `Período de ${day(from)} a ${day(to)}${kind ? `. Somente: ${walletGroups[kind]?.[0] ?? kindNames[kind]}` : ""}`, tables: [
      { title: "Resumo", columns: [cash("Saldo anterior"), cash(bank ? "Entradas" : "Créditos"), cash(bank ? "Saídas" : "Débitos"), cash("Saldo final")], rows: [[d.opening_cents, d.credit_cents, d.debit_cents, d.closing_cents]] },
      { title: "Movimentações", columns, rows: d.rows.map((r) => [dateTime(r.created_at), r.seq, r.description, kindNames[r.kind], r.service_code === null ? null : String(r.service_code), ...(view === "company" ? [] : [r.company]),
        ...(pro ? [] : [r.professional, r.gross_cents, r.fee_cents]), r.net_cents, r.credit_cents || null, r.debit_cents || null, r.balance_cents, statusNames[r.status]]) }] };
  } else if (tipo === "relatorio") {
    ({ from, to } = period(dates));
    if (!finance && !account.companyId) return fail("Relatório não encontrado.", 404);
    const r = await loadReport(from, to, finance ? null : account.companyId);
    doc = { title: "Relatório de serviços", subtitle: `Serviços confirmados de ${day(from)} a ${day(to)}`, tables: [
      { title: "Resumo", columns: [{ title: "Item" }, cash("Valor")], rows: summary(r, !finance) },
      { title: "Quantidade", columns: [{ title: "Item" }, { title: "Total", type: "number" }], rows: [["Serviços confirmados", r.services], ["Cancelados com reserva", r.cancelled]] },
      ...(Object.keys(groupNames) as (keyof typeof groupNames)[]).filter((k) => finance || k !== "company").map((k) => ({ title: `Por ${groupNames[k].toLowerCase()}`, columns: [{ title: groupNames[k] }, { title: "Serviços", type: "number" as const }, cash("Total"), cash("Taxa MLOG"), cash("Prestador")], rows: (r.groups[k] ?? []).map((g) => [g.name, g.services, g.gross_cents, g.fee_cents, g.net_cents]) }))] };
  } else return fail("Arquivo não encontrado.", 404);

  const body = format === "pdf" ? toPdf(doc) : await toExcel(doc);
  return new Response(new Uint8Array(body), { headers: { "content-type": format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "content-disposition": `attachment; filename="mlog-${tipo}-${from}-a-${to}.${format}"`, "cache-control": "private, no-store" } });
}
