import { BellRing, ClipboardList, Search, UserCheck } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { JobCard } from "@/components/job-card";
import { ServiceList, type ListQuery } from "@/components/service-parts";
import { requireMember } from "../../access";

export default async function Page({ searchParams }: { searchParams: Promise<ListQuery & { publicadas?: string }> }) {
  const a = await requireMember(), { publicadas, ...query } = await searchParams;
  if (!a.companyId) return (
    <>
      <h1>Meus serviços</h1>
      <ServiceList base="/conta/servicos" query={query} app={{ card: (s) => <JobCard service={s} href={`/conta/servicos/${s.id}`} status />, empty: query.grupo === "encerrados"
        ? <EmptyState icon={ClipboardList} title="Nenhum serviço encerrado" text="Os serviços concluídos ou cancelados ficam guardados aqui." />
        : <EmptyState icon={ClipboardList} title="Nenhum serviço por aqui" text="Quando uma empresa escolher você, o serviço aparece nesta tela." tips={[[Search, "Encontre uma oferta", "Veja valor, data e local antes de tudo."], [UserCheck, "Toque em Tenho interesse", "A empresa recebe seu perfil e sua nota."], [BellRing, "Espere o aviso", "Se for escolhido, você confirma se aceita."]]}><Link href="/conta/ofertas" className="btn-main">Ver ofertas</Link></EmptyState> }} />
    </>
  );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl">Meus serviços</h1><Link href="/conta/servicos/novo" className="btn-main max-lg:w-full">Publicar serviço</Link></div>
      {/^\d{1,2}$/.test(publicadas ?? "") && <p role="status" className="mt-4 rounded-2xl bg-green-100 p-4 font-medium text-green-950">{publicadas} cargas publicadas. Os motoristas da região já podem ver.</p>}
      <ServiceList base="/conta/servicos" query={query} hideProfessional />
    </>
  );
}
