import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/action-form";
import { addRegion, addVehicleType, toggle } from "../actions";
import { Card, Input, Select } from "@/components/fields";

export default async function Page() {
  await requireStaff("admin");
  const db = await createClient();
  const [m, v, r] = await Promise.all([db.from("service_modalities").select("*").order("id"), db.from("vehicle_types").select("*").order("id"), db.from("regions").select("*").order("state").order("city")]);
  for (const x of [m, v, r]) if (x.error) throw x.error;
  return (
    <>
      <Card title="Modalidades" intro="Só as ativas aparecem para novas publicações.">
        <List table="service_modalities" rows={m.data!.map((x) => ({ id: x.id, active: x.active, name: x.name, note: [x.unit === "per_day" ? "Cobrada por diária" : "Cobrada por serviço", x.requires_rntrc && "exige RNTRC", x.requires_ciot && "exige CIOT"].filter(Boolean).join(", ") }))} />
      </Card>
      <Card title="Tipos de veículo">
        <List table="vehicle_types" rows={v.data!.map((x) => ({ ...x, note: `CNH ${x.cnh} ou superior`.replace("A ou superior", "A") }))} />
        <div className="mt-5"><ActionForm action={addVehicleType} button="Adicionar tipo" resetOnOk><Input name="name" label="Novo tipo de veículo" /><Select name="cnh" label="Categoria mínima da CNH" options={["A", "B", "C", "D", "E"].map((v) => ({ value: v, label: v }))} /></ActionForm></div>
      </Card>
      <Card title="Cidades atendidas">
        <List table="regions" rows={r.data!.map((x) => ({ id: x.id, active: x.active, name: `${x.city}/${x.state}`, note: x.area }))} />
        <div className="mt-5"><ActionForm action={addRegion} button="Adicionar cidade" resetOnOk><Input name="city" label="Cidade" /><Input name="state" label="UF" maxLength={2} /><Input name="area" label="Região (opcional)" /></ActionForm></div>
      </Card>
    </>
  );
}

function List({ table, rows }: { table: string; rows: { id: number; name: string; active: boolean; note?: string | null }[] }) {
  return (
    <ul className="grid gap-x-10 md:grid-cols-2">
      {rows.map((x) => (
        <li key={x.id} className="flex items-center justify-between gap-3 border-b border-line py-2">
          <div><p className="font-medium">{x.name}</p><p className="text-sm text-muted">{x.active ? "Ativo" : "Inativo"}{x.note ? ` · ${x.note}` : ""}</p></div>
          <ActionForm action={toggle} button={x.active ? "Desativar" : "Ativar"} className="hidden"><input type="hidden" name="table" value={table} /><input type="hidden" name="id" value={x.id} /><input type="hidden" name="active" value={String(!x.active)} /></ActionForm>
        </li>
      ))}
    </ul>
  );
}
