# Carteira pré-paga: relatório e configuração

A carteira controla o saldo que cada empresa tem para contratar. **Nenhum dinheiro real passa por ela hoje.** Falta contratar e integrar uma instituição autorizada. Até lá, contas reais ficam bloqueadas e só contas de teste funcionam, em um simulador identificado na tela.

## Como funciona

| Passo | O que acontece com o saldo |
|---|---|
| Empresa deposita | O saldo entra só depois da confirmação do parceiro |
| Empresa publica | Nada. O preço fica congelado |
| Empresa escolhe o profissional | O total é reservado. Sem saldo, a contratação é recusada |
| Profissional recusa, desiste ou o serviço é cancelado | A reserva volta para o saldo, menos a multa, se houver |
| Entrega com comprovante | A empresa confirma ou contesta |
| Empresa não responde | Recebe um aviso e, no fim do prazo (72 horas, configurável), o serviço é confirmado. Exige comprovante e nenhuma contestação |
| Confirmação | O valor sai da reserva: a parte do profissional fica a pagar e a taxa vira receita da Mlog |
| Liberação | Automática quando não há nota fiscal nem prazo exigidos. Nos outros casos, o financeiro libera |
| Parceiro confirma o pagamento | O serviço fica como pago |
| Empresa pede reembolso | O valor sai do saldo disponível e fica separado até o parceiro devolver |

O valor do profissional nunca sofre desconto. A taxa da Mlog é cobrada da empresa, à parte.

Cálculo: disponível = depósitos confirmados − reservas ativas − reembolsos pedidos ou pagos − serviços confirmados − multas.

## Telas

- **Empresa, em Carteira:** saldo, reservado, total utilizado, total reembolsado, extrato por assunto, depósitos e reembolsos.
- **Mlog, em Financeiro:** Carteira (totais e filtros), Reembolsos, Parceiro (divergências, conferência de saldo, operações e tentativas).
- **Página do serviço:** situação do dinheiro, prazo de confirmação e contestação.
- **Regras, Condições:** prazo da confirmação automática.
- **Cadastro da empresa e do profissional:** o administrador liga ou desliga a conta de teste.

## Como testar sem dinheiro

1. Crie as contas pelo site e confirme os e-mails. Em **Profissionais, cadastros não terminados**, use **Usar como conta de teste**: elas já entram aprovadas, sem documentos. Contas que já têm cadastro usam **Transformar em conta de teste**, na página delas.
2. A empresa adiciona saldo e usa **Simular depósito recebido**.
3. Contrate, inicie, entregue e confirme como em um serviço comum.
4. Em **Financeiro, Parceiro, Contas de teste**, simule pagamento, recusa, devolução ou valor diferente.

Contas de teste só trabalham entre si e ficam fora dos totais, extratos e relatórios reais.

## Proteções

- Todo lançamento é feito no banco, em uma transação, com bloqueio das contas envolvidas. O navegador só pede.
- Nenhuma conta fica negativa. O limite pós-pago foi removido.
- Lançamentos não são alterados nem apagados. Correção é estorno.
- Cada pedido tem identificador único. Pedido, aviso ou pagamento repetido não gera segundo lançamento.
- Aviso do parceiro que não confere fica guardado em Divergências, sem mexer no saldo.
- Conta de destino do reembolso: cifrada, no CNPJ da empresa e aprovada pela Mlog. Abrir a chave fica na auditoria.
- Cada empresa lê só a própria carteira.

## Banco de dados

Migrações `20261228000100_wallet_kind.sql` e `20261228000200_wallet.sql`.

- **Criadas:** `payment_settings`, `company_accounts`, `refund_requests`, `refund_history`, `service_disputes`, `partner_operations`, `partner_attempts`, `partner_events`, `balance_checks`.
- **Alteradas:** `companies` e `professionals` (conta de teste), `services` (prazo de confirmação), `commercial_rules` (horas), `ledger_transactions` (simulado e novos tipos), `ledger_accounts` (conta de reembolso).
- **Aproveitadas:** livro de lançamentos, pagamentos, pedidos de depósito, conciliação e auditoria.
- **Rotina nova:** `mlog-carteira`, a cada 10 minutos.

## Arquivos

- **Criados:** `src/lib/wallet.ts`, `src/lib/wallet-actions.ts`, `src/lib/partner/index.ts`, `src/app/api/parceiro/webhook/route.ts`, `src/components/wallet.tsx`, `src/components/test-account.tsx`, `src/app/conta/extrato/reembolsos/page.tsx`, `src/app/admin/financeiro/{carteira,reembolsos,parceiro}/page.tsx`, `supabase/tests/wallet.sql`, `scripts/teste-concorrencia.sh`.
- **Alterados:** telas de extrato, depósitos, contratação, serviço, financeiro, condições e auditoria; minuta do contrato da empresa; testes existentes.

## Testes

| Caso | Onde |
|---|---|
| Depósito, reserva, contratação, entrega, confirmação, pagamento, cancelamento | `wallet.sql` e teste de tela |
| Reembolso parcial e integral (o integral vai até o pedido e o cancelamento) | `wallet.sql` e teste de tela |
| Saldo insuficiente | `wallet.sql`, teste de tela e concorrência |
| Pagamento duplicado | `wallet.sql` e concorrência |
| Falha de webhook: assinatura errada, aviso antigo, repetido, desconhecido e valor diferente | `wallet.sql` |
| Duas contratações ao mesmo tempo | `npm run test:race`, com duas conexões reais |
| Divergência de conciliação | `wallet.sql` |

Comandos: `npm run test:db`, `npm run test:race` e `npx playwright test`.

## Asaas, ambiente de teste

Só contas de teste usam. O código recusa chave de produção e contas reais seguem bloqueadas.

1. O pedido entra na fila (`partner_operations`). O site envia na hora ou pela rotina `mlog-parceiro`, a cada minuto.
2. Depósito vira cobrança Pix com QR Code. Pagamento e reembolso viram transferência para uma chave Pix fictícia do Banco Central. Nenhum dado de cadastro é enviado.
3. O resultado chega por aviso (`/api/parceiro/webhook`) ou pela consulta da rotina. Nos dois casos, valor e situação são lidos de novo no Asaas. Repetição é ignorada.
4. Se o Asaas não responder, a próxima tentativa procura o pedido antes de criar outro.

Configuração: `ASAAS_API_KEY` e `PARTNER_WEBHOOK_KEY` na Vercel; `partner_webhook_key` (a mesma chave) e `partner_url` (`https://…/api/parceiro/enviar`) no Vault. Ligar em **Financeiro, Parceiro, Contas de teste**.

O Asaas desconta a tarifa do Pix do saldo. Por isso, a conferência de saldo mostra essa diferença.
A transferência pode ficar aguardando autorização no painel do Asaas, conforme a configuração de segurança da conta.

## Para operar com dinheiro real

1. Aprovação do Asaas para o modelo, do advogado e do contador.
2. Aceitar a chave de produção, enviar o CNPJ da empresa e a chave Pix verdadeira do profissional, e tratar a escolha da conta pelo TAC.
3. Testar com um valor pequeno e só então preencher `payment_settings.provider`, por migração.

Antes da integração existe o **registro manual**, desligado. Ele serve para a equipe registrar o que um parceiro já contratado confirmou. Não use com conta comum da Mlog.

## Pendências jurídicas e financeiras

- **Advogado:** modelo de guarda do saldo, confirmação automática em 72 horas, regra de contestação, prazo de reembolso, multa de cancelamento e minuta do contrato.
- **Contador:** momento em que a taxa vira receita, nota fiscal da taxa e nota do profissional ou TAC.
- **ANTT:** CIOT e pagamento eletrônico de frete nas cargas com veículo do TAC, e a livre escolha da conta pelo transportador. O sistema exige o CIOT só nessas cargas.

## Limites conhecidos

- Contestação é resolvida pagando ou cancelando. Não há pagamento parcial.
- Na confirmação, o valor sai de "reservado" para "em pagamento", antes de o pagamento terminar, porque já é devido ao profissional.
- Devolução de Pix depois do pagamento reabre a cobrança e exige nova tentativa da equipe.
