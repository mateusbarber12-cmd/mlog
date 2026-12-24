import Link from "next/link";
import { ServiceDetail } from "@/components/service-detail";
import { requireStaff } from "@/lib/auth";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { roles } = await requireStaff();
  return <div className="mx-auto max-w-5xl"><Link href="/admin/servicos" className="inline-flex min-h-11 items-center underline">Serviços</Link><ServiceDetail id={(await params).id} roles={roles} /></div>;
}
