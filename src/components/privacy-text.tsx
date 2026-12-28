import Link from "next/link";

/** Texto do aviso de privacidade, igual no site e dentro do aplicativo. */
export function PrivacyText() {
  return (
    <>
      <h2>O que coletamos</h2>
      <p>No formulário de contato: perfil, nome, empresa, telefone, e-mail, cidade e mensagem. No pedido de cotação, também os serviços, o tamanho da equipe, a escala e a previsão de início. Quem procura vaga entra no banco de talentos e pode pedir a exclusão quando quiser. Se você preferir o WhatsApp, a conversa acontece no aplicativo, que tem as próprias regras de privacidade. O site não usa cookies de publicidade nem de medição. Usamos só os cookies necessários para manter o acesso de quem entra na plataforma.</p>
      <p>No cadastro de empresas: dados da empresa, endereço e responsável. No cadastro de profissionais: nome, CPF, contato, CNH, cidades de atendimento, veículos, documentos enviados (como CNH, comprovantes, currículo e Carteira de Trabalho Digital), conta para recebimento, lições concluídas na integração e, se quiser, uma foto de perfil. A foto aparece só para a equipe da Mlog e para as empresas em que a pessoa se candidatou ou foi escolhida.</p>
      <h2>Para que usamos</h2>
      <p>Para responder ao seu contato, chamar candidatos quando surgir uma vaga, analisar o cadastro, organizar os serviços e registrar pagamentos. Os documentos são vistos só pela equipe de operação e administração. Os dados da conta ficam cifrados e são abertos só pelo financeiro ou pelo sistema na hora de pagar, com registro.</p>
      <p>Quando os pagamentos por Pix e boleto estiverem ligados, enviamos à instituição de pagamento Asaas só o necessário: o nome e o CNPJ da empresa que deposita e a chave Pix e o valor de quem recebe.</p>
      <p>Usamos o currículo e a carteira de trabalho só para conferir a experiência. Quando o serviço ou o seguro pedir, podemos consultar uma empresa gerenciadora de risco, com nome, CPF, CNH e dados do veículo. Guardamos o resultado, a data e a validade, e a empresa que contrata não recebe os detalhes. Você pode perguntar o motivo e pedir a revisão do resultado. Dívida não é motivo de recusa.</p>
      <p>Também enviamos avisos por e-mail sobre seu cadastro e seus serviços e, para profissionais, as ofertas novas. Se você ativar as notificações na tela, guardamos o endereço técnico do aparelho e enviamos por meio do serviço da Apple, do Google, da Mozilla ou da Microsoft. Você pode desligar tudo na página Avisos da sua conta.</p>
      <h2>Seus direitos</h2>
      <p>Você pode <Link href="/excluir-conta" className="underline">excluir sua conta</Link> quando quiser. Lá explicamos o que é apagado e o que a lei nos faz guardar.</p>
      <p>Você também pode pedir acesso, correção ou exclusão dos seus dados pela <Link href="/contato?perfil=outro" className="underline">página de contato</Link>.</p>
    </>
  );
}
