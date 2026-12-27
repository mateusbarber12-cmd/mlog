import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacidade" };

export default function Page() {
  return (
    <article className="wrap max-w-3xl py-12 leading-relaxed md:py-20 [&_h2]:mt-10 [&_h2]:text-2xl! [&_p]:mt-3 [&_p]:text-muted">
      <h1 className="text-4xl!">Aviso de privacidade</h1>
      <h2>O que coletamos</h2>
      <p>No formulário de contato: perfil, nome, empresa, telefone, e-mail, cidade e mensagem. No pedido de cotação, também os serviços, o tamanho da equipe, a escala e a previsão de início. Quem procura vaga entra no banco de talentos e pode pedir a exclusão quando quiser. Se você preferir o WhatsApp, a conversa acontece no aplicativo, que tem as próprias regras de privacidade. O site não usa cookies de publicidade nem de medição. Usamos só os cookies necessários para manter o acesso de quem entra na plataforma.</p>
      <p>No cadastro de empresas: dados da empresa, endereço e responsável. No cadastro de profissionais: nome, CPF, contato, CNH, cidades de atendimento, veículos, documentos enviados e conta para recebimento.</p>
      <h2>Para que usamos</h2>
      <p>Para responder ao seu contato, chamar candidatos quando surgir uma vaga, analisar o cadastro, organizar os serviços e registrar pagamentos. Os documentos são vistos só pela equipe de operação e administração. Os dados da conta ficam cifrados e são abertos só pelo financeiro, com registro de quem abriu.</p>
      <p>Também enviamos avisos por e-mail sobre seu cadastro e seus serviços e, para profissionais, as ofertas novas. Se você ativar as notificações na tela, guardamos o endereço técnico do aparelho e enviamos por meio do serviço da Apple, do Google, da Mozilla ou da Microsoft. Você pode desligar tudo na página Avisos da sua conta.</p>
      <h2>Seus direitos</h2>
      <p>Você pode <Link href="/excluir-conta" className="underline">excluir sua conta</Link> quando quiser. Lá explicamos o que é apagado e o que a lei nos faz guardar.</p>
      <p>Você também pode pedir acesso, correção ou exclusão dos seus dados pela <Link href="/contato?perfil=outro" className="underline">página de contato</Link>.</p>
    </article>
  );
}
