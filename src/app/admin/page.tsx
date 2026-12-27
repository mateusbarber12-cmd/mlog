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
  const d = data as Dashboard;
  const sum = (...keys: string[]) => keys.reduce((t, k) => t + (d.services[k] ?? 0), 0);
  const max = Math.max(1, ...Object.values(d.services));
  const total = sum(...statuses.map(([k]) => k));
  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-3xl">Dashboard</h1>
      {d.finance && (
        <section aria-label="Financeiro" className="mt-6 grid gap-px bg-line sm:grid-cols-2 xl:grid-cols-4">
          <Figure label="Receita de taxas MLOG" value={money(d.finance.fee_cents)} big />
          <Figure label="Bruto movimentado" value={money(d.finance.gross_cents)} big />
          <Figure label="A repassar aos profissionais" value={money(d.finance.pending_cents)} big />
          <Figure label="Crédito das empresas" value={money(d.finance.credit_cents)} big />
        </section>
      )}
      <section aria-label="Serviços" className="mt-4 grid grid-cols-2 gap-px bg-line lg:grid-cols-4">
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
      {roles.some((r) => r !== "finance") && <EmailAlerts>Cotações e ocorrências chegam na hora. Contatos e cadastros novos vêm agrupados.</EmailAlerts>}
    </div>
  );
}

function Figure({ label, value, note, big }: { label: string; value: string | number; note?: string; big?: boolean }) {
  return (
    <div className="min-w-0 bg-white p-5">
      <p className="text-muted">{label}</p>
      <p className={`mt-1 font-semibold ${big ? "text-3xl" : "text-2xl"}`}>{value}</p>
      {note && <p className="mt-1 text-sm text-muted">{note}</p>}
    </div>
  );
}
function Empty({ children }: { children: React.ReactNode }) {
  return <p className="grid min-h-48 place-items-center text-center text-muted">{children}</p>;
}
