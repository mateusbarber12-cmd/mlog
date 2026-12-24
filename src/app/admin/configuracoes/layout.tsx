import { requireStaff } from "@/lib/auth";
import { Tabs } from "./tabs";

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireStaff("admin");
  return <div className="mx-auto max-w-5xl"><h1 className="text-3xl">Regras comerciais</h1><Tabs />{children}</div>;
}
