import { Card } from "@/components/fields";
import { PrivacyText } from "@/components/privacy-text";
import { dateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "../access";
import { TermsTabs } from "../terms-tabs";

export default async function Page() {
  await requireMember();
  const { data } = await (await createClient()).auth.getUser(), at = data.user?.user_metadata.privacy_read_at;
  return (
    <>
      <h1>Contrato e privacidade</h1><TermsTabs current="privacidade" />
      <Card title="Aviso de privacidade" intro={typeof at === "string" && !Number.isNaN(Date.parse(at)) ? `Você confirmou a leitura em ${dateTime(at)}.` : undefined}><div className="leading-relaxed [&_h2]:mt-6 [&_h2]:text-lg! [&_p]:mt-2">
        <PrivacyText /></div></Card>
    </>
  );
}
