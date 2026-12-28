# Carga com veículo: regras de proteção

- **Piso mínimo:** só na lotação. Conta: distância x CCD + CC, por eixos e tipo de carga. Os números oficiais entram em Regras, Piso da ANTT. Sem eles, empresa real não publica lotação; conta de teste publica. Fracionada não passa pela conta.
- **Eixos:** cada tipo de veículo tem os seus. "Piso não se aplica" só com orientação do advogado, principalmente em utilitário, van e Bongo.
- **Vale-pedágio e seguro:** informados na publicação. O início fica bloqueado sem o comprovante do vale, ou sem a apólice.
- **CIOT:** a Mlog não registra nem aprova (decisão da empresa, 28/12/2026). Quando a lei exigir, cabe a quem contrata o transporte. Confirmar com o advogado.
- **Proposta de valor:** uma por profissional em cada carga, sempre acima da oferta. Aceitar troca o preço, escolhe o profissional e reserva o saldo na mesma operação. Se ele desistir, a carga volta ao valor publicado.
- **Repetição:** 10 dias ou mais em 30 na mesma empresa gera aviso para a empresa e no painel da Mlog. É alerta, não bloqueio.
- **Contratos:** três públicos (empresa, motorista e ajudante, transportador). Quem faz as duas coisas aceita os dois.

## Senha pelo CPF
O banco pede o e-mail de recuperação ao Supabase Auth, sem devolver o endereço ao site. Precisa de dois segredos no Vault: `auth_url` (endereço do projeto com `/auth/v1`) e `auth_public_key` (chave publicável).
