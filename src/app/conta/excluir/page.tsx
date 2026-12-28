import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { DeletionTerms } from "@/components/deletion-terms";
import { Card, Input } from "@/components/fields";
import { getAccount } from "@/lib/auth";
import { deleteAccount } from "./actions";

export default async function Page() {
  const account = await getAccount();
  if (!account) redirect("/login");
  if (account.roles.length) redirect("/admin");
  return (
    <>
      {!account.professionalId && <Link href="/conta" className="inline-flex min-h-11 items-center underline">Voltar ao cadastro</Link>}
      <h1 className="text-3xl">Excluir minha conta</h1>
      <Card title="Antes de excluir"><DeletionTerms /></Card>
      <Card title="Confirmar exclusão" intro={`Conta: ${account.email}`}>
        <ActionForm action={deleteAccount} button="Excluir conta definitivamente" className="grid max-w-md gap-4">
          <Input name="password" label="Sua senha" type="password" autoComplete="current-password" required />
          <label className="flex items-start gap-3"><input type="checkbox" name="sure" className="mt-1 size-5 shrink-0 accent-brand-dark" />Entendi que a exclusão é definitiva e não pode ser desfeita.</label>
        </ActionForm>
      </Card>
    </>
  );
}
