import Link from "next/link";
import { ServiceList, type ListQuery } from "@/components/service-parts";
import { requireStaff } from "@/lib/auth";

export default async function Page({ searchParams }: { searchParams: Promise<ListQuery> }) {
  const { roles } = await requireStaff();
  return <div className="mx-auto max-w-6xl"><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl">Serviços</h1>{roles.some((r) => r !== "finance") && <Link href="/admin/servicos/novo" className="btn-main max-lg:w-full">Publicar serviço</Link>}</div><ServiceList base="/admin/servicos" query={await searchParams} showCompany filters /></div>;
}
