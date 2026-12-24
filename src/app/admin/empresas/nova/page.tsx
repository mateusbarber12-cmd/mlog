import { Card } from "@/components/fields";
import { CompanyForm } from "@/components/registration";
import { requireStaff } from "@/lib/auth";

export default async function Page() {
  await requireStaff("admin", "operations");
  return <div className="mx-auto max-w-5xl"><h1 className="text-3xl">Cadastrar empresa</h1><Card title="Dados da empresa"><CompanyForm button="Cadastrar" /></Card></div>;
}
