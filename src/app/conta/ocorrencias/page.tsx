import Link from "next/link";
import { IncidentList, type IncidentQuery } from "@/components/incident-list";
import { requireMember } from "../access";

export default async function Page({ searchParams }: { searchParams: Promise<IncidentQuery> }) {
  const { companyId } = await requireMember("company");
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3"><h1>Ocorrências</h1><Link href="/conta/ocorrencias/nova" className="btn-main">Registrar sinistro ou infração</Link></div>
      <p className="mt-2 text-muted">Acidentes, avarias, multas e outros problemas dos seus serviços.</p>
      <IncidentList query={await searchParams} base="/conta/ocorrencias" services="/conta/servicos" companyId={companyId!} />
    </>
  );
}
