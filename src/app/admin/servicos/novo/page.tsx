import { Card } from "@/components/fields";
import { Publish } from "@/components/publish";
import { requireStaff } from "@/lib/auth";

export default async function Page() {
  await requireStaff("admin", "operations");
  return <div className="mx-auto max-w-5xl"><h1 className="text-3xl">Publicar serviço</h1><Card title="Dados do serviço" intro="O total será reservado do saldo da empresa escolhida."><Publish /></Card></div>;
}
