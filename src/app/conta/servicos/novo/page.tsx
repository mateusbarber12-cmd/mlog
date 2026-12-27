import Link from "next/link";
import { Card } from "@/components/fields";
import { Publish } from "@/components/publish";
import { loadBalances } from "@/components/statement";
import { money } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../../access";

export default async function Page() {
  const { companyId } = await requireMember("company");
  const [b, company] = await Promise.all([loadBalances("company", companyId), (await createClient()).from("companies").select("status, credit_limit_cents").eq("id", companyId!).single()]);
  if (company.error) throw company.error;
  const free = (b.company_credit ?? 0) + company.data.credit_limit_cents;
  return (
    <>
      <h1 className="text-3xl">Publicar serviço</h1>
      {company.data.status !== "approved" ? <p className="mt-4 bg-white p-6 text-lg">A publicação abre quando seu cadastro for aprovado. <Link href="/conta" className="underline">Ver cadastro</Link></p> : (
        <><p className="mt-2 text-lg">Disponível para publicar: <strong className="tabular-nums">{money(free)}</strong>. O total fica reservado ao publicar.</p><Card title="Dados do serviço"><Publish companyId={companyId!} /></Card></>)}
    </>
  );
}
