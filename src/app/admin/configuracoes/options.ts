import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Listas usadas nos formulários de regras. */
export async function loadOptions() {
  await requireStaff("admin");
  const db = await createClient();
  const [m, v, c, r] = await Promise.all([
    db.from("service_modalities").select("id, name").eq("active", true).order("id"),
    db.from("vehicle_types").select("id, name").eq("active", true).order("id"),
    db.from("companies").select("id, legal_name, trade_name").eq("status", "approved").order("legal_name"),
    db.from("regions").select("id, city, state").eq("active", true).order("city"),
  ]);
  for (const x of [m, v, c, r]) if (x.error) throw x.error;
  return {
    db,
    modalities: m.data!.map((x) => ({ value: x.id, label: x.name })),
    vehicles: v.data!.map((x) => ({ value: x.id, label: x.name })),
    companies: c.data!.map((x) => ({ value: x.id, label: x.trade_name || x.legal_name })),
    regions: r.data!.map((x) => ({ value: x.id, label: `${x.city}/${x.state}` })),
  };
}
