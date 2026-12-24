import { ActionForm } from "@/components/action-form";
import { Card, Input } from "@/components/fields";
import { Badge, statusLabels, type Status } from "@/components/registration";
import { dateTime } from "@/lib/format";
import { linkAccount, reviewDocument, reviewRegistration } from "./review-actions";

function Reject({ id, action, button, children }: { id: string; action: typeof reviewDocument; button: string; children: React.ReactNode }) {
  return (
    <details><summary className="flex min-h-12 cursor-pointer items-center px-2 underline">{button}</summary>
      <ActionForm action={action} button={`Confirmar: ${button.toLowerCase()}`} className="grid max-w-md gap-3">{children}<Input id={`motivo-${id}`} name="note" label="Motivo (a pessoa vai ver)" required minLength={5} maxLength={500} /></ActionForm>
    </details>
  );
}
export function DocumentReview({ id }: { id: string }) {
  return (
    <div className="mt-2 flex flex-wrap items-start gap-3">
      <ActionForm action={reviewDocument} button="Aprovar documento" className="hidden"><input type="hidden" name="id" value={id} /><input type="hidden" name="approve" value="true" /></ActionForm>
      <Reject id={id} action={reviewDocument} button="Recusar documento"><input type="hidden" name="id" value={id} /><input type="hidden" name="approve" value="false" /></Reject>
    </div>
  );
}
export function RegistrationReview({ id, table, status, blocked }: { id: string; table: "company" | "professional"; status: Status; blocked?: boolean }) {
  const hidden = (to: Status) => <><input type="hidden" name="id" value={id} /><input type="hidden" name="table" value={table} /><input type="hidden" name="status" value={to} /></>;
  return (
    <div key={status} className="mt-4 flex flex-wrap items-start gap-3">
      {(status === "pending" || status === "suspended") && !blocked && <ActionForm action={reviewRegistration} button={status === "pending" ? "Aprovar cadastro" : "Reativar cadastro"} className="hidden">{hidden("approved")}</ActionForm>}
      {status === "pending" && <Reject id={id} action={reviewRegistration} button="Recusar cadastro">{hidden("rejected")}</Reject>}
      {status === "approved" && <Reject id={id} action={reviewRegistration} button="Suspender cadastro">{hidden("suspended")}</Reject>}
      {status === "rejected" && <ActionForm action={reviewRegistration} button="Voltar para análise" className="hidden">{hidden("pending")}</ActionForm>}
    </div>
  );
}
export function LinkAccount({ companyId, professionalId }: { companyId?: string; professionalId?: string }) {
  return (
    <ActionForm action={linkAccount} button="Liberar acesso" resetOnOk>
      <input type="hidden" name="company_id" value={companyId ?? ""} /><input type="hidden" name="professional_id" value={professionalId ?? ""} />
      <Input name="email" id="acesso-email" label="E-mail da conta" type="email" required hint="A pessoa precisa ter criado e confirmado a conta no site." />
    </ActionForm>
  );
}
const serviceStatus: Record<string, string> = { available: "Disponível", negotiating: "Em negociação", professional_selected: "Motorista selecionado", awaiting_pickup: "Aguardando coleta", in_progress: "Em andamento", delivered: "Entregue", awaiting_payment: "Aguardando pagamento", paid: "Pago", cancelled: "Cancelado" };
export function ServiceHistory({ rows }: { rows: { id: string; code: string | number; status: string; starts_at: string; origin: string }[] }) {
  return <Card title="Histórico de serviços" intro={rows.length ? "Os 20 mais recentes." : undefined}>{rows.length === 0 ? <p className="text-muted">Nenhum serviço ainda.</p> : <ul className="divide-y divide-line">{rows.map((s) => <li key={s.id} className="py-2"><strong>{s.code}</strong> · {serviceStatus[s.status]} · {dateTime(s.starts_at)} · {s.origin}</li>)}</ul>}</Card>;
}
export const StatusTitle = ({ name, status }: { name: string; status: Status }) => <div className="mt-2 flex flex-wrap items-center gap-3"><h1 className="text-3xl">{name}</h1><Badge status={status} label={statusLabels[status]} /></div>;
