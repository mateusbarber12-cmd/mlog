import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { requireStaff } from "@/lib/auth";
import { dateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { Select } from "@/components/fields";
import { Reveal } from "@/components/wallet";
import { createTest, resendTo } from "./actions";

export type Unfinished = { id: string; name: string; email: string; kind: "company" | "professional"; confirmed: boolean; created_at: string };

/** Quem criou conta e parou antes de enviar o cadastro para análise. */
export default async function Page() {
  const { roles } = await requireStaff("admin", "operations");
  const { data, error } = await (await createClient()).rpc("unfinished_signups");
  if (error) throw error;
  const rows = data as Unfinished[];
  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/admin/profissionais" className="inline-flex min-h-11 items-center underline">Profissionais</Link>
      <h1 className="text-3xl">Cadastros não terminados</h1>
      <p className="mt-2 text-muted">Pessoas que criaram conta e pararam no meio. Quando preencherem os dados, passam para Empresas ou Profissionais.</p>
      {rows.length === 0 && <p className="mt-4 bg-white p-10 text-center text-muted">Ninguém parou no meio do cadastro.</p>}
      <ul className="mt-4 grid gap-3">
        {rows.map((x) => (
          <li key={x.id} className="bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4"><h2 className="text-xl">{x.name || "Sem nome"}</h2><span className="text-sm text-muted">{dateTime(x.created_at)}</span></div>
            <p className="text-muted">{x.kind === "company" ? "Empresa" : "Motorista ou ajudante"}</p>
            <p><a className="break-all underline" href={`mailto:${x.email}`}>{x.email}</a></p>
            <p className="mt-2 font-medium">{x.confirmed ? "Confirmou o e-mail. Falta entrar e preencher os dados." : "Falta confirmar o e-mail."}</p>
            {!x.confirmed && <ActionForm action={resendTo} button="Reenviar e-mail" tone="btn-line" className="hidden"><input type="hidden" name="id" value={x.id} /></ActionForm>}
            {x.confirmed && roles.includes("admin") && <Reveal label="Usar como conta de teste"><p className="max-w-3xl">A conta já entra aprovada, sem documentos e com saldo simulado. Ela só trabalha com outras contas de teste e não vira conta real depois.</p>
              <ActionForm action={createTest} button="Criar conta de teste" className="mt-3 max-w-sm"><input type="hidden" name="id" value={x.id} /><Select id={`k-${x.id}`} name="kind" label="Testar como" required defaultValue={x.kind === "company" ? "company" : "helper"} options={[{ value: "helper", label: "Ajudante" }, { value: "driver", label: "Motorista" }, { value: "carrier", label: "Motorista com veículo próprio" }, { value: "company", label: "Empresa" }]} /></ActionForm></Reveal>}
          </li>
        ))}
      </ul>
    </div>
  );
}
