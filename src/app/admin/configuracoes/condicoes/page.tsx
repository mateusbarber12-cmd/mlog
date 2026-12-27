import { percent } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { saveConditions } from "../actions";
import { Card, Input, Select } from "@/components/fields";
import { loadOptions } from "../options";

type Rule = { id: number; company_id: string | null; free_cancel_hours: number; confirm_hours: number; late_cancel_bp: number; late_cancel_professional_bp: number; release_days: number; requires_invoice: boolean };

export default async function Page() {
  const o = await loadOptions();
  const { data, error } = await o.db.from("commercial_rules").select("*").order("company_id", { nullsFirst: true });
  if (error) throw error;
  const base = data.find((r) => !r.company_id) as Rule;
  const own = data.filter((r) => r.company_id) as Rule[];
  const name = (id: string) => o.companies.find((c) => c.value === id)?.label ?? "Empresa não aprovada";
  return (
    <>
      <Card title="Condições padrão" intro="Cada serviço guarda as condições do momento da publicação. Mudanças não alteram serviços já publicados.">
        <ActionForm key={JSON.stringify(base)} action={saveConditions} button="Salvar condições"><input type="hidden" name="company_id" value="" /><Fields rule={base} id="p" /></ActionForm>
      </Card>
      <Card title="Condições por empresa" intro={o.companies.length ? "Substituem o padrão para a empresa escolhida." : "Disponível quando houver empresas aprovadas."}>
        {own.map((r) => (
          <p key={r.id} className="border-b border-line py-3"><strong>{name(r.company_id!)}</strong>: sem multa até {r.free_cancel_hours} h antes, multa de {percent(r.late_cancel_bp)} ({percent(r.late_cancel_professional_bp)} ao profissional), confirmação automática em {r.confirm_hours} h, liberação em {r.release_days} dias, {r.requires_invoice ? "com" : "sem"} nota fiscal.</p>
        ))}
        {o.companies.length > 0 && <div className="mt-4"><ActionForm action={saveConditions} button="Salvar para a empresa"><Select name="company_id" label="Empresa" options={o.companies} /><Fields rule={base} id="e" /></ActionForm></div>}
      </Card>
    </>
  );
}

function Fields({ rule, id }: { rule: Rule; id: string }) {
  const p = (bp: number) => String(bp / 100).replace(".", ",");
  return (
    <>
      <Input id={`${id}-h`} name="free_cancel_hours" label="Cancelar sem multa até (horas antes)" inputMode="numeric" defaultValue={rule.free_cancel_hours} />
      <Input id={`${id}-m`} name="late_cancel_bp" label="Multa após o prazo (%)" inputMode="decimal" defaultValue={p(rule.late_cancel_bp)} />
      <Input id={`${id}-s`} name="late_cancel_professional_bp" label="Parte da multa para o profissional (%)" inputMode="decimal" defaultValue={p(rule.late_cancel_professional_bp)} />
      <Input id={`${id}-c`} name="confirm_hours" label="Confirmar sozinho após (horas)" hint="Só com comprovante e sem contestação. De 24 a 720." inputMode="numeric" defaultValue={rule.confirm_hours} />
      <Input id={`${id}-d`} name="release_days" label="Liberar pagamento após (dias)" inputMode="numeric" defaultValue={rule.release_days} />
      <label className="flex min-h-12 items-center gap-3 self-end"><input type="checkbox" name="requires_invoice" defaultChecked={rule.requires_invoice} className="size-5 accent-brand-dark" />Exigir nota fiscal do profissional</label>
    </>
  );
}
