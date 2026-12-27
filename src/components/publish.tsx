import { createClient } from "@/lib/supabase/server";
import type { AvailableVehicle } from "@/lib/available-vehicle";
import { LoadsForm } from "./loads-form";
import { PublishForm, type Modality } from "./publish-fields";

export async function Publish({ companyId, vehicle, load }: { companyId?: string; vehicle?: AvailableVehicle | null; load?: boolean }) {
  const db = await createClient();
  let cars = db.from("vehicles").select("id, plate, owner_company_id, vehicle_types(name)").eq("active", true).not("owner_company_id", "is", null).order("plate");
  if (companyId) cars = cars.eq("owner_company_id", companyId);
  const [m, v, r, f, c] = await Promise.all([
    db.from("service_modalities").select("id, name, kind, unit").eq("active", true).order("id"), db.from("vehicle_types").select("id, name").eq("active", true).order("id"), db.from("regions").select("id, city, state").eq("active", true).order("city"), cars,
    companyId ? { data: null, error: null } : db.from("companies").select("id, legal_name, trade_name").eq("status", "approved").order("legal_name"),
  ]);
  for (const x of [m, v, r, f, c]) if (x.error) throw x.error;
  // A empresa publica cargas em um formulário próprio, que aceita várias de uma vez.
  const modalities = (m.data as Modality[]).filter((x) => !companyId || (x.kind === "freight") === !!load).sort((a, b) => Number(a.kind === "freight") - Number(b.kind === "freight"));
  const vehicleTypes = v.data!.map((x) => ({ value: x.id, label: x.name })), regions = r.data!.map((x) => ({ value: x.id, label: `${x.city}/${x.state}` }));
  if (companyId && load) return modalities.length ? <LoadsForm companyId={companyId} modalities={modalities} vehicleTypes={vehicleTypes} regions={regions} wanted={vehicle} /> : <p>As cargas com veículo do motorista estão pausadas. Fale com a MLOG.</p>;
  return <PublishForm companyId={companyId} companies={c.data?.map((x) => ({ value: x.id, label: x.trade_name || x.legal_name }))} modalities={modalities} vehicleTypes={vehicleTypes} regions={regions}
    fleet={(f.data as unknown as { id: string; plate: string; owner_company_id: string; vehicle_types: { name: string } }[]).map((x) => ({ id: x.id, company_id: x.owner_company_id, label: `${x.plate} (${x.vehicle_types.name})` }))} />;
}
