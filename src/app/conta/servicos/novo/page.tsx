import { Truck, UserRound } from "lucide-react";
import Link from "next/link";
import { z } from "zod";
import { Card } from "@/components/fields";
import { Publish } from "@/components/publish";
import { loadBalances } from "@/components/statement";
import { money } from "@/lib/format";
import type { AvailableVehicle } from "@/lib/available-vehicle";
import { createClient } from "@/lib/supabase/server";
import { PublishSoon } from "@/components/publish-soon";
import { requireMember } from "../../access";

export default async function Page({ searchParams }: { searchParams: Promise<{ veiculo?: string; carga?: string }> }) {
  const q = await searchParams;
  const { companyId } = await requireMember("company");
  const db = await createClient();
  const [b, company, open] = await Promise.all([loadBalances("company", companyId), db.from("companies").select("status").eq("id", companyId!).single(), db.rpc("can_publish", { p_company: companyId })]);
  if (company.error) throw company.error;
  if (open.error) throw open.error;
  const wantedId = company.data.status === "approved" && z.uuid().safeParse(q.veiculo).success ? q.veiculo : null;
  const found = wantedId ? await db.rpc("available_vehicles", { p_id: wantedId }) : null;
  if (found?.error) throw found.error;
  const vehicle = (found?.data as AvailableVehicle[] | undefined)?.[0] ?? null;
  const load = !!vehicle || !!q.carga || !!q.veiculo;
  return (
    <>
      <h1 className="text-3xl">Contratar</h1>
      <nav aria-label="O que você precisa" className="mt-5 grid gap-3 sm:grid-cols-2">{([["/conta/servicos/novo", !load, UserRound, "Motorista ou ajudante", "Para trabalhar com o seu veículo ou na sua operação."], ["/conta/servicos/novo?carga=1", load, Truck, "Veículo com motorista", "Para levar suas cargas. Publique várias de uma vez."]] as const).map(([href, on, Icon, name, about]) => <Link key={href} href={href} aria-current={on ? "page" : undefined} className="tab flex items-center gap-4 rounded-2xl border border-[#dfe2e4] bg-white p-5 aria-[current=page]:border-brand aria-[current=page]:bg-peach"><Icon aria-hidden className="size-7 shrink-0 text-brand-dark" strokeWidth={1.7} /><span><span className="block text-lg font-semibold">{name}</span><span className="block text-muted">{about}</span></span></Link>)}</nav>
      {company.data.status !== "approved" ? <p className="mt-4 bg-white p-6 text-lg">A publicação abre quando seu cadastro for aprovado. <Link href="/conta" className="underline">Ver cadastro</Link></p> : !open.data ? <PublishSoon /> : (
        <><p className="mt-2 text-lg">Saldo disponível: <strong className="tabular-nums">{money(b.company_credit ?? 0)}</strong>. Publicar não usa o saldo: o valor é reservado quando você escolhe o profissional.</p>{q.veiculo && !vehicle && <p role="status" className="mt-4 bg-white p-5">Este veículo não está mais disponível. <Link href="/conta/veiculos" className="underline">Escolher outro</Link></p>}<Card title={load ? "Dados das cargas" : "Dados do serviço"} intro={load && !vehicle ? "Se preferir, escolha antes um veículo no menu Veículos." : undefined}><Publish key={`${load}-${vehicle?.id}`} companyId={companyId!} vehicle={vehicle} load={load} /></Card></>)}
    </>
  );
}
