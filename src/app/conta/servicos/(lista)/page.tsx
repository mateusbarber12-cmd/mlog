import Link from "next/link";
import { ServiceList, type ListQuery } from "@/components/service-parts";
import { requireMember } from "../../access";

export default async function Page({ searchParams }: { searchParams: Promise<ListQuery & { publicadas?: string }> }) {
  const a = await requireMember(), { publicadas, ...query } = await searchParams;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl">Meus serviços</h1>{a.companyId ? <Link href="/conta/servicos/novo" className="btn-main">Publicar serviço</Link> : null}</div>
      {a.companyId && /^\d{1,2}$/.test(publicadas ?? "") && <p role="status" className="mt-4 rounded-2xl bg-green-100 p-4 font-medium text-green-950">{publicadas} cargas publicadas. Os motoristas da região já podem ver.</p>}
      <ServiceList base="/conta/servicos" query={query} showCompany={!a.companyId} hideProfessional={!a.companyId} />
    </>
  );
}
