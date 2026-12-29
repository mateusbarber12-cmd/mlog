import { WhatsappLink } from "@/components/whatsapp";
import { requireMember } from "../access";
import { HelpList } from "./help-list";

export default async function Page() {
  await requireMember("professional");
  return (
    <>
      <h1>Central de ajuda</h1>
      <HelpList />
      <p className="mt-9 flex flex-wrap items-center gap-4 text-muted">Não encontrou?<WhatsappLink text="Olá! Uso o Mlog Conecta e preciso de ajuda.">Falar com a Mlog</WhatsappLink></p>
    </>
  );
}
