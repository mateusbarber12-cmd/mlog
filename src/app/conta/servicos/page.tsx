import Link from "next/link";
import { ServiceList, type ListQuery } from "@/components/service-parts";
import { requireMember } from "../access";

export default async function Page({ searchParams }: { searchParams: Promise<ListQuery> }) {
  const a = await requireMember();
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl">Meus serviços</h1>{a.companyId ? <Link href="/conta/servicos/novo" className="btn-main">Publicar serviço</Link> : <Link href="/conta/ofertas" className="btn-main">Ver ofertas</Link>}</div>
      <ServiceList base="/conta/servicos" query={await searchParams} showCompany={!a.companyId} />
    </>
  );
}
