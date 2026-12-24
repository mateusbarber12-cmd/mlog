import type { FormState } from "./parse";

const fields: Record<string, string> = { legal_name: "a razão social", contact_name: "o responsável", phone: "o telefone", email: "o e-mail", postal_code: "o CEP", street: "a rua", street_number: "o número", district: "o bairro", city: "a cidade", state: "a UF", full_name: "o nome", kinds: "se você é motorista, ajudante ou os dois", holder: "o nome do titular", file: "o arquivo", reason: "o motivo" };
const messages: Record<string, string> = {
  invalid_cnpj: "CNPJ inválido. Confira os caracteres.", cnpj_taken: "Este CNPJ já está cadastrado. Fale com a MLOG para receber acesso.",
  invalid_cpf: "CPF inválido. Confira os números.", cpf_taken: "Este CPF já está cadastrado. Fale com a MLOG para receber acesso.",
  invalid_cnh: "Informe o número da CNH (11 dígitos), a categoria e a validade.", locked: "O cadastro já foi analisado. Fale com a MLOG para alterar os dados.",
  already_registered: "Esta conta já tem um perfil na plataforma.", invalid_plate: "Placa inválida. Use ABC1234 ou ABC1D23.", plate_taken: "Esta placa já está cadastrada.",
  invalid_expiry: "Informe a validade. Documentos vencidos não são aceitos.", has_pending: "Ainda há pendências no cadastro.", invalid_stage: "A situação do cadastro mudou. Atualize a página.",
  user_not_found: "Nenhuma conta confirmada com este e-mail. Peça para a pessoa criar a conta no site.", already_linked: "Este cadastro já tem uma conta vinculada.",
  invalid_holder_document: "CPF ou CNPJ do titular inválido.", holder_mismatch: "Para conta própria, use o seu CPF ou o CNPJ do cadastro.", invalid_pix: "A chave Pix não confere com o tipo escolhido.",
  insufficient_balance: "Saldo insuficiente para este lançamento.", invalid_date: "Informe uma data válida, até hoje.", not_reversible: "Este lançamento não aceita estorno avulso.",
  too_long: "Algum campo passou de 200 letras.",
};

export function dbError(error: { code?: string; message: string }): FormState {
  if (error.message in messages) return { error: messages[error.message] };
  if (error.code === "23505" && error.message.includes("request_key")) return { error: "Este lançamento já foi registrado. Atualize a página para ver o extrato." };
  if (error.code === "23505" && error.message.includes("reverses_id")) return { error: "Este lançamento já foi estornado." };
  const missing = error.message.match(/^missing_(\w+)$/)?.[1];
  if (missing && fields[missing]) return { error: `Informe ${fields[missing]}.` };
  if (error.code === "42501") return { error: "Você não tem permissão para fazer isso." };
  console.error("db", error.code, error.message);
  return { error: "Não foi possível salvar. Tente de novo em instantes." };
}
