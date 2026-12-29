import { ChevronRight, FileSignature, KeyRound, LogOut, UserRound, UserX, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/fields";
import { ProfileMenu } from "@/components/profile-menu";
import { Header, ProfessionalArea } from "@/components/professional-area";
import { CarrierSteps, companyFacts, CompanyForm, Facts, ProfessionalSteps, Vehicles, type Company } from "@/components/registration";
import { getAccount } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../../(auth)/actions";
import { loadStart } from "../start";

export default async function Page({ searchParams }: { searchParams: Promise<{ perfil?: string }> }) {
  const account = await getAccount();
  if (!account) redirect("/login");
  if (!account.active) return <><h1 className="text-4xl">Acesso suspenso</h1><p className="mt-4 text-lg">Fale com a MLOG para saber mais.</p><DeleteLink /></>;
  if (account.roles.length) redirect("/admin");
  if (account.companyId) return <><CompanyArea id={account.companyId} /><CompanyLinks /><div className="max-lg:hidden"><DeleteLink /></div></>;
  if (account.professionalId) {
    const start = await loadStart();
    if (start.mustRead) redirect("/conta/contrato");
    return start.status === "approved" ? <ProfileMenu start={start} /> : <><ProfessionalArea id={account.professionalId} /><ProfileMenu start={start} compact /></>;
  }
  const known = { full_name: account.name === account.email ? "" : account.name, email: account.email };
  const kind = (await searchParams).perfil ?? account.wants;
  return (
    <>
      <h1 className="text-3xl">Complete seu cadastro</h1>
      <nav aria-label="Tipo de cadastro" className="mt-5 flex flex-wrap gap-1">
        {[["transportador", "Transportador (TAC)"], ["profissional", "Motorista ou ajudante"], ["empresa", "Empresa"]].map(([v, label]) => <Link key={v} href={`?perfil=${v}`} aria-current={kind === v ? "page" : undefined} className="flex min-h-11 items-center rounded-md px-4 font-medium aria-[current=page]:bg-ink aria-[current=page]:text-white">{label}</Link>)}
      </nav>
      {kind === "empresa" ? <Card title="Dados da empresa"><CompanyForm button="Enviar para análise" /></Card>
        : kind === "transportador" ? <Card title="Agregue seu veículo" intro="Cadastro de transportador autônomo de cargas (TAC). Sem exclusividade: você escolhe as cargas. Depois de salvar, você envia os documentos."><CarrierSteps known={known} /></Card>
        : kind === "profissional" ? <section aria-label="Cadastro" className="mt-4 bg-white p-5 sm:p-6"><ProfessionalSteps known={known} /></section>
        : <p className="mt-4 bg-white p-6">Escolha o tipo de cadastro para começar.</p>}
      <DeleteLink />
    </>
  );
}

const DeleteLink = () => <p className="mt-8"><Link href="/conta/excluir" className="inline-flex min-h-11 items-center text-muted underline underline-offset-4">Excluir minha conta</Link></p>;

const line = "flex min-h-13 w-full items-center gap-3.5 text-left";
/** No celular, o que no computador fica no menu lateral e no topo. */
const CompanyLinks = () => (
  <nav aria-label="Conta" className="card mt-4 bg-white px-4 py-1 lg:hidden"><ul className="divide-y divide-[#edf0f3]">
    {([["/conta/perfil", UserRound, "Meu perfil"], ["/conta/contrato", FileSignature, "Contrato e privacidade"], ["/recuperar-senha", KeyRound, "Trocar senha"], ["/conta/excluir", UserX, "Excluir minha conta"]] as [string, LucideIcon, string][]).map(([href, Icon, label]) => <li key={href}><Link href={href} className={line}><Icon aria-hidden className="size-5 text-muted" strokeWidth={1.8} /><span className="flex-1">{label}</span><ChevronRight aria-hidden className="size-4.5" /></Link></li>)}
    <li><form action={signOut}><button className={`${line} text-red-800`}><LogOut aria-hidden className="size-5" strokeWidth={1.8} />Sair da conta</button></form></li>
  </ul></nav>
);

async function CompanyArea({ id }: { id: string }) {
  const { data, error } = await (await createClient()).from("companies").select("*").eq("id", id).single();
  if (error) throw error;
  const c = data as Company, editable = c.status === "pending" || c.status === "rejected";
  return (
    <>
      <Header name={c.trade_name || c.legal_name} status={c.status} note={c.review_note} texts={{
        pending: "A MLOG está analisando seu cadastro.", approved: "Seu cadastro está aprovado. Você já pode publicar serviços.",
        rejected: "Corrija os dados e salve para uma nova análise.", suspended: "Fale com a MLOG para regularizar." }} />
      <Card title="Dados da empresa" intro={editable ? undefined : "Para alterar, fale com a MLOG."}>{editable ? <CompanyForm key={c.status} company={c} button={c.status === "rejected" ? "Salvar e reenviar" : "Salvar dados"} /> : <Facts items={companyFacts(c)} />}</Card>
      <Vehicles companyId={id} />
    </>
  );
}
