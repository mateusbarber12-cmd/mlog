import { ReportView } from "@/components/report-view";
import { requireMember } from "../access";

export default async function Page({ searchParams }: { searchParams: Promise<{ de?: string; ate?: string }> }) {
  const { companyId } = await requireMember("company");
  return <ReportView companyId={companyId} query={await searchParams} />;
}
