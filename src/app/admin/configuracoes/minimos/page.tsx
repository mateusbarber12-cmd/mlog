import { day, money, today } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { addMinimum, endMinimum } from "../actions";
import { Card, Input, Select } from "@/components/fields";
import { loadOptions } from "../options";

export default async function Page() {
  const o = await loadOptions();
  const { data, error } = await o.db.from("minimum_rates").select("*, service_modalities(name), vehicle_types(name), regions(city, state)")
    .or(`valid_to.is.null,valid_to.gte.${today()}`).order("modality_id").order("id", { ascending: false });
  if (error) throw error;
  return (
    <>
      <Card title="Valores mínimos" intro="A empresa não consegue publicar abaixo destes valores. Sem regra, não há mínimo.">
        {data.length === 0 && <p className="text-muted">Nenhum valor mínimo definido.</p>}
        <ul className="divide-y divide-line">
          {data.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div><p className="text-lg font-semibold">{money(r.minimum_cents)}</p><p>{[r.service_modalities?.name, r.vehicle_types?.name, r.regions && `${r.regions.city}/${r.regions.state}`].filter(Boolean).join(" · ")}</p><p className="text-sm text-muted">Desde {day(r.valid_from)}</p></div>
              <ActionForm action={endMinimum} button="Encerrar" className="hidden"><input type="hidden" name="id" value={r.id} /></ActionForm>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Novo valor mínimo">
        <ActionForm action={addMinimum} button="Criar valor mínimo" resetOnOk>
          <Select name="modality_id" label="Modalidade" options={o.modalities} />
          <Input name="minimum_cents" label="Mínimo por diária ou viagem (R$)" inputMode="decimal" />
          <Select name="vehicle_type_id" label="Tipo de veículo" empty="Todos" options={o.vehicles} />
          <Select name="region_id" label="Cidade" empty="Todas" options={o.regions} />
        </ActionForm>
      </Card>
    </>
  );
}
