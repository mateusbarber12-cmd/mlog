import { Card } from "@/components/fields";
import { ProfessionalForm } from "@/components/registration";
import { requireStaff } from "@/lib/auth";

export default async function Page() {
  await requireStaff("admin", "operations");
  return <div className="mx-auto max-w-5xl"><h1 className="text-3xl">Cadastrar profissional</h1><Card title="Dados do profissional" intro="A conta para recebimento é informada pelo próprio profissional."><ProfessionalForm button="Cadastrar" /></Card></div>;
}
