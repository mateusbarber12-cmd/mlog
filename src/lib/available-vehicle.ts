export type AvailableVehicle = { id: string; type_id: number; type: string; body: string | null; capacity_kg: number | null; driver: string; city: string | null; cities: number; points: number; rating: number | null; done: number; days: number; trips: number };
export const bodies = ["Aberta", "Baú", "Sider", "Refrigerada", "Outra"];
export const vehicleLine = (v: Pick<AvailableVehicle, "type" | "body" | "capacity_kg">) => [v.type, v.body && `carroceria ${v.body.toLowerCase()}`, v.capacity_kg && `${v.capacity_kg.toLocaleString("pt-BR")} kg`].filter(Boolean).join(", ");
