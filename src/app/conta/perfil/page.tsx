import Link from "next/link";
import { Card } from "@/components/fields";
import { ContactForm } from "@/components/contact-form";
import { createClient } from "@/lib/supabase/server";
import { loadContact, requireMember } from "../access";

export default async function Page() {
  const a = await requireMember("company");
  const [contact, company] = await Promise.all([loadContact(), (await createClient()).from("companies").select("legal_name, trade_name").eq("id", a.companyId!).single()]);
  if (company.error) throw company.error;
  return (
    <>
      <h1>Meu perfil</h1>
      <p className="mt-2 text-muted">Você acessa o painel de {company.data.trade_name || company.data.legal_name}.</p>
      <Card title="Dados de contato"><ContactForm contact={contact} email={a.email} /></Card>
      <p className="mt-6 flex flex-wrap gap-x-7"><Link href="/recuperar-senha" className="inline-flex min-h-11 items-center underline underline-offset-4">Trocar minha senha</Link><Link href="/conta/excluir" className="inline-flex min-h-11 items-center text-muted underline underline-offset-4">Excluir minha conta</Link></p>
    </>
  );
}
