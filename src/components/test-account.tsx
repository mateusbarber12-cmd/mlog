import { ActionForm } from "./action-form";
import { Card } from "./fields";
import { Reveal } from "./wallet";
import { createClient } from "@/lib/supabase/server";
import { setTestAccount } from "@/lib/wallet-actions";

/** Liga o simulador para um cadastro. Só o administrador vê. */
export async function TestAccount({ company, professional }: { company?: string; professional?: string }) {
  const { data, error } = await (await createClient()).from(company ? "companies" : "professionals").select("is_test").eq("id", (company ?? professional)!).single();
  if (error) throw error;
  return (
    <Card title={data.is_test ? "Conta de teste" : "Conta real"} intro={data.is_test ? "Usa o simulador e fica fora dos totais. Só trabalha com outras contas de teste." : undefined}>
      <Reveal label={data.is_test ? "Voltar para conta real" : "Transformar em conta de teste"}>
        <p className="max-w-3xl">{data.is_test ? "Só é possível sem saldo, serviço em andamento ou histórico simulado. O profissional volta para análise." : "Serve para treinar o fluxo com dinheiro simulado. Só é possível sem saldo, serviço em andamento ou histórico real."}</p>
        <ActionForm action={setTestAccount} button={data.is_test ? "Usar como conta real" : "Usar como conta de teste"} tone="btn-line" className="hidden"><input type="hidden" name="company" value={company ?? ""} /><input type="hidden" name="professional" value={professional ?? ""} /><input type="hidden" name="test" value={String(!data.is_test)} /></ActionForm>
      </Reveal>
    </Card>
  );
}
