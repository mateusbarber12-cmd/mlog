"use client";
import { Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { vehicleLine, type AvailableVehicle } from "@/lib/available-vehicle";
import { publishLoads } from "@/lib/service-actions";
import { ActionForm } from "./action-form";
import { DressFields } from "./dress-fields";
import { FreightFields } from "./freight-fields";
import { Input, Select } from "./fields";
import { closedPrice } from "@/lib/load-terms";
import type { Modality } from "./publish-fields";

type Option = { value: string | number; label: string };
type Load = { key: number; city: string; stops: string; areas: string; weight: string; price: string; km: string; dedicated: boolean; scheduled: boolean; appointment: string };
const MAX = 30;
const blank = { stops: "", areas: "", weight: "", km: "", dedicated: false, scheduled: false, appointment: "" };

/** Publica uma ou várias cargas que saem do mesmo lugar, na mesma data. */
export function LoadsForm({ companyId, modalities, vehicleTypes, regions, wanted }: { companyId: string; modalities: Modality[]; vehicleTypes: Option[]; regions: Option[]; wanted?: AvailableVehicle | null }) {
  const next = useRef(1), [loads, setLoads] = useState<Load[]>([{ key: 0, ...blank, city: "", price: "" }]), [kind, setKind] = useState(""), [modality, setModality] = useState(String(modalities[0]?.id ?? ""));
  const unit = modalities.find((m) => String(m.id) === modality)?.unit, daily = unit === "per_day", byStop = unit === "per_stop";
  const set = (key: number, change: Partial<Load>) => setLoads((all) => all.map((l) => (l.key === key ? { ...l, ...change } : l)));
  // A nova carga aproveita cidade e valor da anterior, que costumam se repetir.
  const add = () => setLoads((all) => { const last = all[all.length - 1]; return [...all, { key: next.current++, ...blank, city: last.city, price: last.price }]; });
  return (
    <ActionForm action={publishLoads} tone="btn-main" button={loads.length > 1 ? `Publicar ${loads.length} cargas` : "Publicar carga"} preview="Ver valor total" className="grid gap-8">
      <input type="hidden" name="company_id" value={companyId} /><input type="hidden" name="loads" value={JSON.stringify(loads.map(({ city, stops, areas, weight, price, km, dedicated, scheduled, appointment }) => ({ city, stops, areas, weight, price, km, dedicated: dedicated && kind !== "partial", scheduled, appointment })))} />
      {wanted && <div className="rounded-2xl bg-peach p-4"><input type="hidden" name="wanted_vehicle" value={wanted.id} /><input type="hidden" name="vehicle_type_id" value={wanted.type_id} /><strong>{wanted.driver} recebe o convite ao publicar.</strong><span className="block">{vehicleLine(wanted)}</span></div>}
      <fieldset><legend className="mb-4 text-lg font-semibold">1. De onde sai e quando</legend>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2"><Input name="origin" label="Endereço de coleta" required minLength={5} maxLength={200} /></div>
          <Select name="origin_region_id" label="Cidade da coleta" empty="Escolha" required options={regions} />
          <Input name="starts_at" label="Início" type="datetime-local" required /><Input name="due_at" label="Término previsto" type="datetime-local" required />
          {!wanted && <Select name="vehicle_type_id" label="Tipo de veículo" empty="Escolha" required options={vehicleTypes} />}
          <div><label className="label" htmlFor="modality_id">Forma de pagamento</label><select id="modality_id" name="modality_id" className="field" value={modality} onChange={(e) => setModality(e.target.value)}>{modalities.map((m) => <option key={m.id} value={m.id}>{m.unit === "per_day" ? "Por diária" : m.unit === "per_stop" ? "Por entrega" : "Por carga"}</option>)}</select><p className="mt-1 text-sm text-muted">{daily ? "Valor por dia de trabalho." : byStop ? "Valor de cada entrega vezes o número de paradas." : "Valor fechado pela carga inteira."}</p></div>
          {daily && <Input name="units" label="Quantidade de diárias" type="number" min={1} max={60} defaultValue="1" required />}
        </div></fieldset>
      <fieldset><legend className="text-lg font-semibold">2. {wanted ? "A carga" : "As cargas"}</legend>
        {!wanted && <p className="mt-1 mb-4 text-muted">Cada carga vira uma oferta, com um motorista e um veículo.</p>}
        <ol className="mt-3 grid gap-4">{loads.map((l, i) => { const id = (f: string) => `${f}-${l.key}`; return (
          <li key={l.key} className="rounded-2xl border border-[#dfe2e4] p-4 sm:p-5">
            <div className="mb-3 flex min-h-11 items-center justify-between"><h3>Carga {i + 1}</h3>{loads.length > 1 && <button type="button" onClick={() => setLoads((all) => all.filter((x) => x.key !== l.key))} aria-label={`Remover carga ${i + 1}`} className="grid size-11 place-items-center rounded-full text-muted hover:bg-[#f3f3f3] hover:text-red-800"><Trash2 aria-hidden className="size-5" /></button>}</div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="lg:col-span-2"><label className="label" htmlFor={id("cidade")}>Cidade das entregas</label><select id={id("cidade")} required className="field" value={l.city} onChange={(e) => set(l.key, { city: e.target.value })}><option value="">Escolha</option>{regions.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select></div>
              <div><label className="label" htmlFor={id("paradas")}>{daily ? "Paradas por dia" : "Paradas"}</label><input id={id("paradas")} type="number" min={1} max={200} required className="field" value={l.stops} onChange={(e) => set(l.key, { stops: e.target.value })} /></div>
              <div><label className="label" htmlFor={id("peso")}>Peso em kg (opcional)</label><input id={id("peso")} inputMode="decimal" maxLength={12} className="field" value={l.weight} onChange={(e) => set(l.key, { weight: e.target.value })} /></div>
              <div className="sm:col-span-2 lg:col-span-3"><label className="label" htmlFor={id("bairros")}>Bairros das entregas</label><input id={id("bairros")} required minLength={3} maxLength={500} placeholder="Cabula, Pernambués, Brotas" className="field" value={l.areas} onChange={(e) => set(l.key, { areas: e.target.value })} /></div>
              <div className="sm:col-span-2 lg:col-span-1"><label className="label" htmlFor={id("valor")}>{daily ? "Valor da diária (R$)" : byStop ? "Valor por entrega (R$)" : "Valor da carga (R$)"}</label><input id={id("valor")} inputMode="decimal" required maxLength={20} className="field" value={l.price} onChange={(e) => set(l.key, { price: e.target.value })} /></div>
              <div><label className="label" htmlFor={id("km")}>{daily ? "KM estimado por dia" : "KM estimado"}</label><input id={id("km")} type="number" min={1} max={10000} required className="field" value={l.km} onChange={(e) => set(l.key, { km: e.target.value })} /></div>
              <div className="flex flex-wrap gap-x-6 sm:col-span-2 lg:col-span-3 lg:pt-7">
                {kind !== "partial" && <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-brand-dark" checked={l.dedicated} onChange={(e) => set(l.key, { dedicated: e.target.checked })} />Carga dedicada</label>}
                <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-brand-dark" checked={l.scheduled} onChange={(e) => set(l.key, { scheduled: e.target.checked })} />Entrega com agendamento</label>
              </div>
              {l.scheduled && <div className="sm:col-span-2 lg:col-span-4"><label className="label" htmlFor={id("agenda")}>Horário de cada parada</label><textarea id={id("agenda")} required minLength={3} maxLength={500} rows={3} placeholder={"1ª parada: 8h, Brotas\n2ª parada: 10h30, Cabula"} className="field" value={l.appointment} onChange={(e) => set(l.key, { appointment: e.target.value })} /></div>}
            </div>
          </li>); })}</ol>
        {!wanted && loads.length < MAX && <button type="button" onClick={add} className="btn-line mt-4"><Plus aria-hidden className="size-5" />Adicionar carga</button>}
        <p className="mt-4 text-sm text-muted">Conte o KM da coleta até a última entrega. Carga dedicada quer dizer que o veículo leva só esta carga.</p>
        <p className="mt-2 text-sm text-muted">O valor é fechado, pela carga realizada. {closedPrice} A taxa da MLOG é somada a ele.</p>
      </fieldset>
      <fieldset><legend className="mb-4 text-lg font-semibold">3. Tipo de carga, pedágio e seguro</legend><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><FreightFields kind={kind} onKind={setKind} /></div></fieldset>
      <div><DressFields /></div>
      <div><label className="label" htmlFor="notes">Observações para todas as cargas (opcional)</label><textarea id="notes" name="notes" rows={3} maxLength={1000} className="field" aria-describedby="notes-dica" /><p id="notes-dica" className="mt-1 text-sm text-muted">Exemplo: nota na portaria, telefone de quem recebe.</p></div>
    </ActionForm>
  );
}
