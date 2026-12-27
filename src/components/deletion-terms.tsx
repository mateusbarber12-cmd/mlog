/** O que sai e o que fica quando a conta é excluída. Precisa acompanhar finish_account_deletion no banco. */
export function DeletionTerms() {
  return (
    <div className="space-y-5 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
      <div><p className="font-semibold">Apagamos na hora</p><ul><li>Seu acesso, e-mail e senha</li><li>Telefone, endereço, dados da CNH e cidades de atendimento</li><li>Documentos enviados e contas Pix que nunca receberam repasse</li><li>Mensagens e inscrição no banco de talentos feitas com o mesmo e-mail</li></ul></div>
      <div><p className="font-semibold">Guardamos se você já fez ou contratou serviços</p><ul><li>Nome, CPF ou CNPJ de quem participou e o registro do contrato aceito</li><li>Serviços, comprovantes, placas usadas e movimentações, com a conta que recebeu repasse</li></ul><p className="mt-2">Esses registros servem para obrigações fiscais e defesa em processos, pelo prazo exigido em lei. Eles não são usados para contato.</p></div>
      <div><p className="font-semibold">O que impede a exclusão</p><ul><li>Serviço em aberto: conclua, desista ou cancele antes</li><li>Saldo a receber ou crédito na plataforma: fale com a MLOG para acertar</li></ul></div>
    </div>
  );
}
