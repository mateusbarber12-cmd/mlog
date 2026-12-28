import Link from "next/link";
import { ServiceDetail } from "@/components/service-detail";
import { requireMember } from "../../access";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireMember();
  return <>{a.companyId && <Link href="/conta/servicos" className="inline-flex min-h-11 items-center underline">Meus serviços</Link>}<ServiceDetail id={(await params).id} roles={[a.companyId ? "company" : "professional"]} /></>;
}
