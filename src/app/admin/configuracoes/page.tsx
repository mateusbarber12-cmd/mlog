import { day, money, percent } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { addFee, endFee, simulate } from "./actions";
import { Card, Input, Select } from "@/components/fields";
import { loadOptions } from "./options";

export default async function Page() {
  const o = await loadOptions();
  const { data, error } = await o.db.from("fee_rules").select("*, companies(legal_name, trade_name), company_contracts(title), service_modalities(name), vehicle_types(name)")
    .order("active", { ascending: false }).order("id", { ascending: false }).limit(200);
  if (error) throw error;
  return (
    <>
      <Card title="Taxas em vigor" intro="A regra mais específica vence: contrato, empresa, modalidade e padrão. Para mudar uma taxa, crie a nova e encerre a antiga.">
        <ul className="divide-y divide-line">
          {data.filter((r) => r.active).map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div>
                <p className="text-lg font-semibold">{[r.percent_bp > 0 && percent(r.percent_bp), r.fixed_cents > 0 && money(r.fixed_cents)].filter(Boolean).join(" + ")}</p>
                <p>{scope(r)}</p>
                <p className="text-sm text-muted">{[volume(r), r.min_cents !== null && `mínimo ${money(r.min_cents)}`, r.max_cents !== null && `máximo ${money(r.max_cents)}`, `desde ${day(r.valid_from)}`].filter(Boolean).join(" · ")}</p>
              </div>
              <ActionForm action={endFee} button="Encerrar" className="hidden"><input type="hidden" name="id" value={r.id} /></ActionForm>
            </li>
          ))}
        </ul>
        {data.some((r) => !r.active) && (
          <details className="mt-2"><summary className="flex min-h-11 cursor-pointer items-center underline">Taxas encerradas</summary>
            <ul>{data.filter((r) => !r.active).map((r) => <li key={r.id} className="py-1">{percent(r.percent_bp)} · {scope(r)} · {day(r.valid_from)} a {r.valid_to ? day(r.valid_to) : "—"}</li>)}</ul>
          </details>
        )}
      </Card>
      <Card title="Nova taxa">
        <ActionForm action={addFee} button="Criar taxa" resetOnOk>
          <Input name="percent_bp" label="Percentual (%)" inputMode="decimal" defaultValue="0" />
          <Input name="fixed_cents" label="Valor fixo por operação (R$)" inputMode="decimal" />
          <Select name="modality_id" label="Modalidade" empty="Todas" options={o.modalities} />
          <Select name="company_id" label="Empresa" empty="Todas" options={o.companies} />
          <Select name="vehicle_type_id" label="Tipo de veículo" empty="Todos" options={o.vehicles} />
          <div className="grid grid-cols-2 gap-3"><Input name="min_cents" label="Mínima (R$)" inputMode="decimal" /><Input name="max_cents" label="Máxima (R$)" inputMode="decimal" /></div>
          <Input name="monthly_units_from" label="Volume no mês, de" inputMode="numeric" defaultValue="0" hint="Soma de diárias e viagens da empresa." />
          <Input name="monthly_units_to" label="Volume no mês, até" inputMode="numeric" hint="Em branco: sem limite." />
        </ActionForm>
      </Card>
      <Card title="Simular um serviço" intro="Usa as mesmas regras da publicação. Nada é gravado.">
        <ActionForm action={simulate} button="Simular">
          <Select id="sim-modality" name="modality_id" label="Modalidade" options={o.modalities} />
          <Input id="sim-price" name="price" label="Valor por diária ou viagem (R$)" inputMode="decimal" />
          <Input id="sim-units" name="units" label="Quantidade" inputMode="numeric" defaultValue="1" />
          <Select id="sim-company" name="company_id" label="Empresa" empty="Sem taxa própria" options={o.companies} />
          <Select id="sim-vehicle" name="vehicle_type_id" label="Tipo de veículo" empty="Não informado" options={o.vehicles} />
          <Input id="sim-monthly" name="monthly" label="Volume da empresa no mês" inputMode="numeric" defaultValue="1" />
        </ActionForm>
      </Card>
    </>
  );
}

type Rule = { companies: { legal_name: string; trade_name: string | null } | null; company_contracts: { title: string } | null; service_modalities: { name: string } | null; vehicle_types: { name: string } | null; monthly_units_from: number; monthly_units_to: number | null };
const scope = (r: Rule) => [r.company_contracts?.title, r.companies?.trade_name || r.companies?.legal_name, r.service_modalities?.name, r.vehicle_types?.name].filter(Boolean).join(" · ") || "Padrão para todas as empresas e modalidades";
const volume = (r: Rule) => (r.monthly_units_to !== null ? `volume de ${r.monthly_units_from} a ${r.monthly_units_to}` : r.monthly_units_from > 0 ? `volume a partir de ${r.monthly_units_from}` : "");
