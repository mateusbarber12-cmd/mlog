import Link from "next/link";
import { EmailAlerts } from "@/components/email-alerts";
import { requireStaff } from "@/lib/auth";
import { money } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { MonthlyChart, type Month } from "./monthly-chart";

type Dashboard = {
  companies: number; companies_pending: number; professionals: number; professionals_active: number;
  professionals_pending: number; late_services: number; services: Record<string, number>;
  finance: null | { gross_cents: number; fee_cents: number; credit_cents: number; pending_cents: number; months: Month[] };
};
const statuses = [
  ["available", "Disponível"], ["negotiating", "Em negociação"], ["professional_selected", "Profissional selecionado"],
  ["awaiting_pickup", "Aguardando coleta"], ["in_progress", "Em andamento"], ["delivered", "Entregue"],
  ["awaiting_payment", "Aguardando pagamento"], ["paid", "Pago"], ["cancelled", "Cancelado"],
] as const;

export default async function Page() {
  const { roles } = await requireStaff();
  const { data, error } = await (await createClient()).rpc("admin_dashboard");
  if (error) throw error;
  const ops = roles.some((r) => r !== "finance"), repeats = ops ? await (await createClient()).rpc("repeat_alerts") : null;
  if (repeats?.error) throw repeats.error;
  const repeated = (repeats?.data ?? []) as { professional_id: string; professional: string; company_id: string; company: string; days: number }[];
  const d = data as Dashboard;
  const sum = (...keys: string[]) => keys.reduce((t, k) => t + (d.services[k] ?? 0), 0);
  const max = Math.max(1, ...Object.values(d.services));
  const total = sum(...statuses.map(([k]) => k));
  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-3xl">Dashboard</h1>
      {d.finance && (
        <section aria-label="Financeiro" className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Figure label="Receita de taxas MLOG" value={money(d.finance.fee_cents)} big />
          <Figure label="Bruto movimentado" value={money(d.finance.gross_cents)} big />
          <Figure label="A repassar aos profissionais" value={money(d.finance.pending_cents)} big />
          <Figure label="Saldo das empresas" value={money(d.finance.credit_cents)} big />
        </section>
      )}
      <section aria-label="Serviços" className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Figure label="Serviços disponíveis" value={sum("available", "negotiating")} note="Inclui os em negociação" />
        <Figure label="Em andamento" value={sum("professional_selected", "awaiting_pickup", "in_progress")} note={d.late_services ? `${d.late_services} em atraso` : "Nenhum em atraso"} />
        <Figure label="Concluídos" value={sum("delivered", "awaiting_payment", "paid")} />
        <Figure label="Cancelados" value={sum("cancelled")} />
        <Figure label="Empresas cadastradas" value={d.companies} note={`${d.companies_pending} aguardando análise`} />
        <Figure label="Profissionais cadastrados" value={d.professionals} note={`${d.professionals_pending} aguardando análise`} />
        <Figure label="Profissionais ativos" value={d.professionals_active} note="Com cadastro aprovado" />
        <Figure label="Total de serviços" value={total} />
      </section>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {d.finance && (
          <section className="min-w-0 bg-white p-5">
            <h2 className="text-xl">Movimento nos últimos seis meses</h2>
            {d.finance.months.some((m) => m.gross_cents) ? <MonthlyChart months={d.finance.months} /> : <Empty>O gráfico aparece após a primeira entrega confirmada.</Empty>}
          </section>
        )}
        <section className="min-w-0 bg-white p-5">
          <h2 className="text-xl">Serviços por etapa</h2>
          {total ? (
            <dl className="mt-4 grid gap-3">
              {statuses.map(([k, label]) => (
                <div key={k} className="grid grid-cols-[9.5rem_1fr_2rem] items-center gap-3">
                  <dt className="text-sm">{label}</dt>
                  <div aria-hidden className="h-4">{d.services[k] ? <div className="h-full rounded-r bg-[#d9600a]" style={{ width: `${(d.services[k] / max) * 100}%` }} /> : null}</div>
                  <dd className="text-right font-semibold tabular-nums">{d.services[k] ?? 0}</dd>
                </div>
              ))}
            </dl>
          ) : <Empty>Nenhum serviço publicado ainda.</Empty>}
        </section>
      </div>
      {repeated.length > 0 && <section className="mt-4 bg-white p-5"><h2 className="text-xl">Mesma pessoa, mesma empresa</h2><p className="mt-1 text-muted">10 dias ou mais nos últimos 30. A repetição pode ser entendida como vínculo de emprego: converse com a empresa sobre revezar.</p>
        <ul className="mt-3 divide-y divide-line">{repeated.map((x) => <li key={x.professional_id + x.company_id} className="flex flex-wrap justify-between gap-2 py-3"><span><Link className="font-semibold underline" href={`/admin/profissionais/${x.professional_id}`}>{x.professional}</Link> em <Link className="underline" href={`/admin/empresas/${x.company_id}`}>{x.company}</Link></span><strong>{x.days} dias</strong></li>)}</ul></section>}
      {ops && <EmailAlerts>Cotações e ocorrências chegam na hora. Contatos e cadastros novos vêm agrupados.</EmailAlerts>}
    </div>
  );
}

function Figure({ label, value, note, big }: { label: string; value: string | number; note?: string; big?: boolean }) {
  return (
    <div className="min-w-0 bg-white p-5">
      <p className="text-muted max-lg:text-sm">{label}</p>
      <p className={`mt-1 font-semibold tabular-nums ${big ? "text-xl lg:text-[1.6rem]" : "text-2xl"}`}>{value}</p>
      {note && <p className="mt-1 text-sm text-muted max-lg:text-xs">{note}</p>}
    </div>
  );
}
function Empty({ children }: { children: React.ReactNode }) {
  return <p className="grid min-h-48 place-items-center text-center text-muted">{children}</p>;
}
