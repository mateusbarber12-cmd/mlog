import Link from "next/link";
import { ProfessionalArea } from "@/components/professional-area";
import { requireMember } from "../access";

export default async function Page() {
  const { professionalId } = await requireMember("professional");
  return <><Link href="/conta" className="inline-flex min-h-11 items-center underline underline-offset-4">Voltar ao perfil</Link><ProfessionalArea id={professionalId!} /></>;
}
