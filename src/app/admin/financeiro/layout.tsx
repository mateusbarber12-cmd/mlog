import { requireStaff } from "@/lib/auth";
import { FinanceTabs } from "./tabs";

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireStaff("admin", "finance");
  return <div className="mx-auto max-w-7xl"><FinanceTabs />{children}</div>;
}
