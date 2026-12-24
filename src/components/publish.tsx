import { createClient } from "@/lib/supabase/server";
import { PublishForm, type Modality } from "./publish-fields";

export async function Publish({ companyId }: { companyId?: string }) {
  const db = await createClient();
  let cars = db.from("vehicles").select("id, plate, owner_company_id, vehicle_types(name)").eq("active", true).not("owner_company_id", "is", null).order("plate");
  if (companyId) cars = cars.eq("owner_company_id", companyId);
  const [m, v, r, f, c] = await Promise.all([
    db.from("service_modalities").select("id, name, kind, unit").eq("active", true).order("id"), db.from("vehicle_types").select("id, name").eq("active", true).order("id"), db.from("regions").select("id, city, state").eq("active", true).order("city"), cars,
    companyId ? { data: null, error: null } : db.from("companies").select("id, legal_name, trade_name").eq("status", "approved").order("legal_name"),
  ]);
  for (const x of [m, v, r, f, c]) if (x.error) throw x.error;
  // Diária e viagem são o foco: aparecem antes do frete com veículo próprio.
  const modalities = (m.data as Modality[]).sort((a, b) => Number(a.kind === "freight") - Number(b.kind === "freight"));
  return <PublishForm companyId={companyId} companies={c.data?.map((x) => ({ value: x.id, label: x.trade_name || x.legal_name }))} modalities={modalities} vehicleTypes={v.data!.map((x) => ({ value: x.id, label: x.name }))} regions={r.data!.map((x) => ({ value: x.id, label: `${x.city}/${x.state}` }))}
    fleet={(f.data as unknown as { id: string; plate: string; owner_company_id: string; vehicle_types: { name: string } }[]).map((x) => ({ id: x.id, company_id: x.owner_company_id, label: `${x.plate} (${x.vehicle_types.name})` }))} />;
}
