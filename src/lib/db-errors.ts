import type { FormState } from "./parse";

const fields: Record<string, string> = { legal_name: "a razão social", contact_name: "o responsável", phone: "o telefone", email: "o e-mail", postal_code: "o CEP", street: "a rua", street_number: "o número", district: "o bairro", city: "a cidade", state: "a UF", full_name: "o nome", kinds: "o que você faz", holder: "o nome do titular", file: "o arquivo", reason: "o texto, com 5 a 500 letras", origin: "o local de início", destination: "o destino e a cidade", receiver: "quem recebeu ou acompanhou o serviço", rating: "a nota, de 1 a 5", invoice_number: "o número da nota fiscal" };
const messages: Record<string, string> = {
  invalid_cnpj: "CNPJ inválido. Confira os caracteres.", cnpj_taken: "Este CNPJ já está cadastrado. Fale com a MLOG para receber acesso.",
  invalid_cpf: "CPF inválido. Confira os números.", cpf_taken: "Este CPF já está cadastrado. Fale com a MLOG para receber acesso.",
  invalid_cnh: "Informe o número da CNH (11 dígitos), a categoria e a validade.", locked: "O cadastro já foi analisado. Fale com a MLOG para alterar os dados.",
  already_registered: "Esta conta já tem um perfil na plataforma.", invalid_plate: "Placa inválida. Use ABC1234 ou ABC1D23.", plate_taken: "Esta placa já está cadastrada.",
  invalid_expiry: "Informe a validade. Documentos vencidos não são aceitos.", has_pending: "Ainda há pendências no cadastro.", invalid_stage: "A situação do cadastro mudou. Atualize a página.",
  user_not_found: "Nenhuma conta confirmada com este e-mail. Peça para a pessoa criar a conta no site.", already_linked: "Este cadastro já tem uma conta vinculada.",
  invalid_holder_document: "CPF ou CNPJ do titular inválido.", holder_mismatch: "Para conta própria, use o seu CPF ou o CNPJ do cadastro.", invalid_pix: "A chave Pix não confere com o tipo escolhido.",
  insufficient_balance: "Saldo insuficiente para este lançamento.", invalid_date: "Informe uma data válida, até hoje.", not_reversible: "Este lançamento não aceita estorno avulso.",
  company_not_approved: "A empresa precisa estar aprovada para publicar.", invalid_modality: "Escolha uma modalidade ativa.", invalid_start: "O início precisa ser no futuro, em até um ano.",
  invalid_end: "O término precisa ser depois do início, em até 90 dias.", invalid_units: "Informe de 1 a 60 diárias.", invalid_vehicle: "Escolha um veículo compatível com o serviço.", invalid_type: "Escolha o tipo de veículo.",
  invalid_region: "Escolha uma cidade atendida.", below_minimum: "O valor está abaixo do mínimo definido pela MLOG.", no_fee_rule: "Nenhuma taxa vale para este caso. Fale com a MLOG.", invalid_amount: "Informe um valor maior que zero.",
  not_approved: "O cadastro do profissional não está aprovado.", wrong_kind: "O serviço pede outro tipo de profissional.", wrong_region: "O serviço é fora das cidades de atendimento.", cnh_expired: "A CNH vence antes do fim do serviço.",
  risk_pending: "A análise de risco deste profissional está pendente ou vencida. Fale com a Mlog.", missing_risk_provider: "Informe a gerenciadora contratada em Risco.", invalid_risk_check: "Informe o resultado e o número da consulta.",
  wrong_cnh: "A categoria da CNH não permite conduzir este veículo.", missing_rntrc: "Esta carga exige o RNTRC no cadastro do motorista.", missing_vehicle: "A carga exige um veículo próprio, ativo, do tipo pedido, que aguente o peso e tenha o CRLV aprovado.", busy: "Já existe um serviço aceito neste horário.",
  offer_declined: "Esta pessoa já recusou o serviço.", offer_expired: "O horário de início já passou.", too_early_start: "O início só pode ser registrado a partir de 12 horas antes do horário combinado.", missing_ciot: "A MLOG precisa registrar o CIOT antes do início.",
  invalid_ciot: "Informe o CIOT só com números, de 12 a 16 dígitos.", too_early: "O prazo de liberação ainda não terminou.", missing_invoice: "Falta a nota fiscal do profissional.",
  own_access: "Você não pode mudar o próprio acesso.", has_profile: "Esta conta já é de uma empresa ou profissional. Use outro e-mail.",
  missing_account: "O profissional ainda não informou a conta para recebimento.", payout_changed: "A lista de valores mudou. Atualize a página e confira de novo.", missing_reference: "Informe a identificação do comprovante.",
  invalid_file: "O arquivo precisa ter de 1 a 5.000 movimentações.", nothing_new: "Todas as linhas deste arquivo já foram importadas.", match_changed: "Este registro não está mais disponível. Atualize a página.", reconciled: "Este lançamento já foi conciliado. Desfaça a conciliação antes de estornar.",
  staff_account: "Contas da equipe são removidas pelo administrador.", open_services: "Você tem serviço em aberto. Conclua, desista ou cancele antes de excluir a conta.",
  open_balance: "Há saldo na sua conta. Fale com a MLOG para acertar antes de excluir.", files_left: "Alguns documentos ainda não foram apagados. Tente de novo.",
  invalid_name: "Informe o nome completo.", invalid_phone: "Informe o WhatsApp com DDD.", missing_job: "Escolha a área e o cargo.", invalid_due: "Escolha uma data de hoje até 30 dias.",
  too_many_requests: "Você já tem 5 pedidos abertos. Conclua ou cancele um deles.", missing_instructions: "Informe os dados de pagamento.", request_changed: "Este pedido já foi concluído ou cancelado. Atualize a página.",
  registration_not_approved: "O cadastro precisa estar aprovado.",
  invalid_loads: "Informe de 1 a 30 cargas. Para convidar um veículo, publique uma por vez.",
  invalid_stops: "Informe de 1 a 200 paradas.", missing_areas: "Informe os bairros das entregas.", invalid_body: "Escolha o tipo de carroceria.", vehicle_unfit: "Este veículo não serve para a carga. Confira o peso, as datas e a disponibilidade.",
  invalid_contract: "O contrato precisa de título e de um texto com 200 a 60.000 letras.", no_draft: "Salve o rascunho antes de publicar.", cpf_signed: "O CPF está no contrato aceito. Para corrigir, fale com a Mlog.", course_unfinished: "Conclua todas as lições antes de pegar o certificado.", invalid_photo: "Não foi possível usar esta foto. Escolha outra.", contract_blanks: "Ainda há campos entre colchetes para preencher.", invalid_contract_settings: "Confira os dados da Mlog. Prazos de 1 a 30 dias úteis e de 1 a 24 meses, sem colchetes no texto.", contract_changed: "Saiu uma nova versão do contrato. Atualize a página.",
  invalid_signer: "Informe o nome completo e a função.", contract_pending: "Leia e aceite o contrato da Mlog antes de continuar. Ele está na página Contrato.",
  partner_missing: "Depósitos e pagamentos reais estão bloqueados até a Mlog ligar o parceiro financeiro.", test_account: "Conta de teste usa só o simulador.", test_mismatch: "Contas de teste só trabalham com contas de teste.",
  wallet_low: "Saldo insuficiente para contratar. Adicione saldo em Minha Carteira e escolha de novo.", open_dispute: "Há uma contestação aberta neste serviço.", refund_open: "Você tem um reembolso em andamento. Conclua ou cancele antes de trocar a conta.",
  pix_other_cnpj: "Use o CNPJ do cadastro da empresa.", missing_destination_account: "Informe a conta que vai receber o reembolso.", refund_over_balance: "O valor é maior que o saldo disponível. O que está reservado não pode ser reembolsado.",
  account_not_checked: "Confira e aprove a conta de destino antes.", missing_partner: "Informe o nome do parceiro financeiro.", invalid_distance: "Informe o KM estimado, de 1 a 10.000.", invalid_appointment: "Informe o horário de cada parada em até 500 letras.", invalid_dress: "Confira a vestimenta exigida. A outra exigência pode ter até 200 letras.", invalid_category: "Escolha a categoria.", invalid_incident_date: "Confira a data: ela não pode ser futura nem de antes do serviço.", missing_place: "Informe onde aconteceu.", missing_injured: "Informe se alguém se feriu.", duplicate_fine: "Esta multa já foi registrada neste serviço.", too_many_files: "Cada ocorrência aceita até 15 arquivos.", already_reviewed: "Este serviço já foi avaliado.", invalid_device: "Este navegador não pode receber notificações.", no_device: "Ative as notificações neste aparelho antes.", wait_push: "Aguarde 30 segundos para enviar outro teste.", account_test_only: "Este perfil foi criado só para teste e não vira conta real. Crie outra conta.", not_confirmed: "A pessoa precisa confirmar o e-mail antes.", account_in_use: "A conta tem saldo, pedido ou serviço em aberto. Conclua antes de mudar.", account_history: "A conta já tem histórico. Use outra conta para os testes.",
  amount_mismatch: "O valor do aviso não confere com o pedido.", unknown_operation: "A operação deste aviso não existe aqui.", already_settled: "Esta operação já foi concluída.", late_failure: "O aviso chegou fora de ordem.", operation_cancelled: "O pedido já tinha sido cancelado.",
  missing_cargo: "Informe se é lotação ou fracionada e o tipo de carga.", dedicated_is_full: "Carga dedicada ocupa o veículo inteiro: marque lotação.", invalid_toll: "Informe se há pedágio e o valor do vale.", invalid_insurance: "Informe a seguradora e o número da apólice.",
  floor_unknown: "A Mlog ainda não cadastrou o piso mínimo da ANTT para esta carga. Fale com a Mlog antes de publicar.", below_floor: "O valor está abaixo do piso mínimo da ANTT para esta carga. Aumente o valor e veja o total de novo.",
  missing_toll: "Falta a empresa registrar o vale-pedágio.", missing_insurance: "Falta registrar o seguro da carga.", missing_load_docs: "Preencha os dados antes de salvar.",
  proposal_low: "Informe um valor maior que o da oferta.", proposal_reason: "Escreva o motivo, com pelo menos 5 letras.", proposal_once: "Você já fez uma proposta para esta carga.",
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
