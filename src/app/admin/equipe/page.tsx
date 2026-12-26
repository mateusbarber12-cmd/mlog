import { ActionForm } from "@/components/action-form";
import { Card, Input, Select } from "@/components/fields";
import { requireStaff, roleLabels, type StaffRole } from "@/lib/auth";
import { dateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { removeStaff, resetTwoSteps, setRole } from "./actions";

type Member = { id: string; name: string; email: string; role: StaffRole; me: boolean; two_steps: boolean; last_sign_in: string | null };
const roles = Object.entries(roleLabels).map(([value, label]) => ({ value, label }));

export default async function Page() {
  await requireStaff("admin");
  const { data, error } = await (await createClient()).rpc("list_staff");
  if (error) throw error;
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-3xl">Equipe</h1>
      <Card title="Dar acesso" intro="A pessoa precisa antes criar uma conta no site e confirmar o e-mail. Se ela já for da equipe, o papel é trocado.">
        <ActionForm action={setRole} button="Salvar acesso" resetOnOk className="grid gap-4 sm:grid-cols-2"><Input name="email" label="E-mail da conta" type="email" required /><Select name="role" label="Papel" empty="Escolha" required options={roles} /></ActionForm>
        <ul className="mt-5 list-disc space-y-1 pl-5 text-muted"><li>Administrador: vê e altera tudo, menos a chave Pix dos profissionais.</li><li>Operação: cadastros, serviços e contatos. Não vê taxas nem caixa.</li><li>Financeiro: créditos, repasses, conciliação e relatórios. Vê a chave Pix.</li></ul>
      </Card>
      <Card title="Quem tem acesso">
        <ul className="divide-y divide-line">{(data as Member[]).map((m) => (
          <li key={m.id + m.role} className="py-4"><p className="text-lg font-semibold">{m.name || m.email}{m.me && " (você)"}</p>
            <p className="break-words">{roleLabels[m.role]}, {m.email}</p>
            <p className="text-sm text-muted">{m.two_steps ? "Duas etapas ativas" : "Duas etapas ainda não configuradas"}. {m.last_sign_in ? `Último acesso em ${dateTime(m.last_sign_in)}` : "Nunca entrou"}.</p>
            {!m.me && <details><summary className="flex min-h-11 cursor-pointer items-center underline">Alterar acesso</summary><div className="flex flex-wrap gap-4">
              {m.two_steps && <ActionForm action={resetTwoSteps} button="Refazer duas etapas" className="hidden"><input type="hidden" name="id" value={m.id} /></ActionForm>}
              <ActionForm action={removeStaff} button="Retirar da equipe" className="hidden"><input type="hidden" name="id" value={m.id} /></ActionForm></div></details>}
          </li>))}</ul>
      </Card>
    </div>
  );
}
