import Link from "next/link";
import { IncidentList, type IncidentQuery } from "@/components/incident-list";
import { requireMember } from "../access";

export default async function Page({ searchParams }: { searchParams: Promise<IncidentQuery> }) {
  const { companyId, professionalId } = await requireMember();
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3"><h1>Ocorrências</h1><Link href="/conta/ocorrencias/nova" className="btn-main max-sm:w-full">Registrar ocorrência</Link></div>
      <p className="mt-2 text-muted">{companyId ? "Problemas na rota, acidentes, avarias e multas dos seus serviços." : "Problemas na rota, acidentes, avarias e multas. A empresa e a Mlog são avisadas na hora."}</p>
      <IncidentList query={await searchParams} base="/conta/ocorrencias" services="/conta/servicos" companyId={companyId ?? undefined} professionalId={professionalId ?? undefined} />
    </>
  );
}
