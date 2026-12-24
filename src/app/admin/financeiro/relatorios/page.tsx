import { ReportView } from "@/components/report-view";
import { requireStaff } from "@/lib/auth";

export default async function Page({ searchParams }: { searchParams: Promise<{ de?: string; ate?: string }> }) {
  await requireStaff("admin", "finance");
  return <ReportView companyId={null} query={await searchParams} />;
}
