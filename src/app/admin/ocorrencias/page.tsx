import { IncidentList, type IncidentQuery } from "@/components/incident-list";
import { requireStaff } from "@/lib/auth";

export default async function Page({ searchParams }: { searchParams: Promise<IncidentQuery> }) {
  await requireStaff();
  return <div className="mx-auto max-w-4xl"><h1 className="text-3xl">Ocorrências</h1><p className="mt-2">Sinistros, infrações e outros problemas. Abra o serviço para ver os arquivos e registrar a solução.</p><IncidentList query={await searchParams} base="/admin/ocorrencias" services="/admin/servicos" /></div>;
}
