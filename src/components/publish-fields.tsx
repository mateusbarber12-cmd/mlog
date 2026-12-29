"use client";
import { useState } from "react";
import { publishService } from "@/lib/service-actions";
import { ActionForm } from "./action-form";
import { DeliveryCities, type City } from "./delivery-cities";
import { DressFields } from "./dress-fields";
import { FreightFields } from "./freight-fields";
import { Input, Select } from "./fields";

type Option = { value: string | number; label: string };
export type Modality = { id: number; name: string; kind: string; unit: string };
export type FleetVehicle = { id: string; company_id: string; label: string };

/** Mostra só os campos que a modalidade usa. As regras são conferidas de novo no banco. */
export function PublishForm({ companyId, companies, modalities, vehicleTypes, regions, fleet }: { companyId?: string; companies?: Option[]; modalities: Modality[]; vehicleTypes: Option[]; regions: Option[]; fleet: FleetVehicle[] }) {
  const [modalityId, setModality] = useState(String(modalities[0]?.id ?? "")), [company, setCompany] = useState(companyId ?? String(companies?.[0]?.value ?? "")), [vehicle, setVehicle] = useState(""), [kind, setKind] = useState(""), [cities, setCities] = useState<City[]>([]);
  const m = modalities.find((x) => String(x.id) === modalityId), daily = m?.unit === "per_day", helper = m?.kind === "helper_daily", own = m?.kind === "driver_daily" || m?.kind === "driver_trip", freight = m?.kind === "freight";
  const cars = fleet.filter((v) => v.company_id === company);
  return (
    <ActionForm action={publishService} button="Publicar serviço" preview="Ver valor total">
      {companies ? <div><label className="label" htmlFor="company_id">Empresa</label><select id="company_id" name="company_id" className="field" value={company} onChange={(e) => { setCompany(e.target.value); setVehicle(""); }}>{companies.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></div> : <input type="hidden" name="company_id" value={company} />}
      <div className={companies ? "" : "sm:col-span-2 lg:col-span-3"}><label className="label" htmlFor="modality_id">Modalidade</label><select id="modality_id" name="modality_id" className="field sm:max-w-md" value={modalityId} onChange={(e) => { setModality(e.target.value); setVehicle(""); }}>{modalities.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
      <Input name="origin" label={daily && !freight ? "Local de trabalho" : "Endereço de coleta"} required maxLength={200} />
      <Select name="origin_region_id" label={daily && !freight ? "Cidade" : "Cidade da coleta"} empty="Escolha" required options={regions} />
      {!daily && !freight && <><Input name="destination" label="Endereço de entrega" required maxLength={200} /><Select name="destination_region_id" label="Cidade da entrega" empty="Escolha" required options={regions} /></>}
      {freight && <><Input name="stops" label={daily ? "Paradas por dia" : "Quantidade de paradas"} type="number" min={1} max={200} required /><div className="sm:col-span-2 lg:col-span-3"><input type="hidden" name="cities" value={JSON.stringify(cities)} /><DeliveryCities value={cities} onChange={setCities} options={regions} /></div>
        <Input name="distance_km" label={daily ? "KM estimado por dia" : "KM estimado"} type="number" min={1} max={10000} required />
        {kind !== "partial" && <label className="flex min-h-11 items-center gap-2 self-end"><input type="checkbox" name="dedicated" value="true" className="size-5 accent-brand-dark" />Carga dedicada</label>}<FreightFields kind={kind} onKind={setKind} />
        <div className="sm:col-span-2 lg:col-span-3"><label className="label" htmlFor="appointment">Horário de cada parada, se houver agendamento (opcional)</label><textarea id="appointment" name="appointment" minLength={3} maxLength={500} rows={2} className="field" /></div></>}
      <Input name="starts_at" label="Início" type="datetime-local" required />
      <Input name="due_at" label="Término previsto" type="datetime-local" required />
      {own && cars.length > 0 && <div><label className="label" htmlFor="vehicle_id">Veículo da frota</label><select id="vehicle_id" name="vehicle_id" className="field" value={vehicle} onChange={(e) => setVehicle(e.target.value)}><option value="">Definir depois</option>{cars.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</select></div>}
      {!helper && !vehicle && <Select name="vehicle_type_id" label="Tipo de veículo" empty="Escolha" required options={vehicleTypes} />}
      {(!daily || freight) && <><Input name="weight" label="Peso em kg (opcional)" inputMode="decimal" /><Input name="volume" label="Volume em m³ (opcional)" inputMode="decimal" /></>}
      {daily && <Input name="units" label="Quantidade de diárias" inputMode="numeric" defaultValue="1" required />}
      <Input name="price" label={daily ? "Valor de cada diária (R$)" : freight ? m?.unit === "per_stop" ? "Valor por entrega (R$)" : "Valor da carga (R$)" : "Valor para o profissional (R$)"} inputMode="decimal" required hint="A taxa da MLOG é somada a este valor." />
      <DressFields />
      <div className="sm:col-span-2 lg:col-span-3"><label className="label" htmlFor="notes">{helper ? "O que será feito" : "Observações (opcional)"}</label><textarea id="notes" name="notes" required={helper} rows={3} maxLength={1000} className="field" /></div>
    </ActionForm>
  );
}
