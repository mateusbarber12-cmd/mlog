# Lançamento da MLOG

Siga na ordem. Marque cada item. Nenhuma senha ou chave entra no GitHub nem em conversas: elas ficam só nos painéis indicados.

## 1. Antes de tudo
- [ ] Repositório **privado** no GitHub (Settings, fim da página, "Change visibility")
- [ ] Verificação em duas etapas ligada nas contas do GitHub, Supabase, Vercel e domínio
- [ ] Parecer do advogado: contrato com empresas, contrato com motoristas, termos de uso, aviso de privacidade, guarda do dinheiro das empresas, vínculo trabalhista e CIOT
- [ ] Parecer do contador: impostos sobre a taxa, nota fiscal e percentual cobrado
- [ ] Consulta do nome MotoristaLog no INPI

## 2. Supabase (banco, login e documentos)
Plano Pro: o gratuito pausa projetos parados e não oferece cópias de segurança para baixar.
- [ ] Criar o projeto na região **São Paulo**. Guardar a senha do banco em um gerenciador de senhas
- [ ] Aplicar as migrações: ligar o repositório em Project Settings, Integrations, GitHub, com Working directory `.` e "Deploy to production" na branch `main`. As migrações rodam no envio seguinte à ligação. Pelo terminal: `npx supabase link` e `npx supabase db push`
- [ ] Database, Extensions: conferir `pgcrypto`, `btree_gist` e `supabase_vault`
- [ ] Authentication, URL Configuration: Site URL `https://mlogsolucoes.com.br`
- [ ] Authentication, Sign In / Providers, Email: confirmação de e-mail **ligada**, senha com 10 caracteres ou mais, letras e números
- [ ] Authentication, Multi-Factor: aplicativo autenticador (TOTP) **ligado**. Sem isso a equipe não entra
- [ ] Authentication, Emails, SMTP: serviço de envio próprio, com remetente do domínio. Desligar o rastreamento de links no serviço
- [ ] Authentication, Emails, Templates: colar os três modelos de `supabase/templates` em Confirm signup, Invite user e Reset password
- [ ] Authentication, Rate Limits: ligar "Enable IP address forwarding" e ajustar o limite de e-mails por hora
- [ ] Settings, API Keys: criar uma chave secreta só para `SUPABASE_AUTH_FORWARD_KEY`
- [ ] Database, Settings: exigir SSL
- [ ] Rodar o Security Advisor e resolver os avisos

Não rode `supabase config push`: o arquivo `config.jsonc` tem endereços do ambiente local.

## 3. Vercel (site e aplicativo)
Plano Pro: o gratuito não permite uso comercial.
- [ ] Importar o repositório. Em Settings, Functions, escolher a região **São Paulo (gru1)**
- [ ] Variáveis de produção:

| Nome | Valor |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL do projeto |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | chave publicável |
| `NEXT_PUBLIC_SITE_URL` | `https://mlogsolucoes.com.br` |
| `SUPABASE_AUTH_FORWARD_KEY` | chave secreta criada para isso, marcada como Sensitive |

`SUPABASE_SECRET_KEY` **não** vai para a Vercel: só os scripts de administração usam.
- [ ] Domínio: adicionar `mlogsolucoes.com.br` e `www`, e criar no painel do domínio os registros que a Vercel mostrar

## 4. Primeiro administrador
1. Crie a conta em `/criar-conta` e confirme o e-mail. Não preencha cadastro de empresa nem de motorista.
2. No Supabase, SQL Editor, rode com o seu e-mail:
   ```sql
   insert into public.staff_roles (user_id, role)
   select id, 'admin' from auth.users where email = 'SEU-EMAIL' and email_confirmed_at is not null;
   ```
3. Entre no site e configure as duas etapas. Os demais acessos são dados em **Equipe**.
4. Tenha **dois administradores**: um refaz as duas etapas do outro se o celular for perdido. Se só houver um, apague o registro dele em `auth.mfa_factors` pelo SQL Editor.

## 5. Conferência no ar, antes de divulgar
- [ ] Regras comerciais: taxa, multa, prazo de liberação, mínimos, cidades e CNH por veículo
- [ ] Criar conta, confirmar e-mail e recuperar senha com e-mails de Gmail e Outlook
- [ ] Um serviço completo com uma empresa e um motorista reais avisados do teste, de valor baixo: depósito, publicação, aceite, entrega, confirmação, liberação e repasse
- [ ] Importar o extrato real do banco na conciliação
- [ ] Instalar o MotoristaLog em um Android e em um iPhone
- [ ] Fazer uma cópia de segurança e restaurar em um projeto Supabase de teste

## 6. Cópias de segurança
O Supabase Pro guarda cópias diárias do banco por 7 dias, **sem os documentos enviados**. Por isso existe a cópia própria, cifrada, com banco, documentos e a chave das contas Pix.

Precisa de Docker e Node. Crie `.env.backup` (o Git ignora) com `DATABASE_URL` (Session pooler), `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY` e `BACKUP_PASSWORD` com 16 caracteres ou mais.

```bash
npm run backup
```

- Faça toda semana e antes de cada atualização. Guarde o arquivo em outro lugar, com acesso restrito.
- **Sem a senha do backup, a cópia não abre.** Guarde no gerenciador de senhas.
- Para restaurar: crie um projeto novo, aplique as migrações, aponte `.env.backup` para ele e rode o comando abaixo. Ele recusa projetos que já tenham usuários.

```bash
npm run restore -- backups/ARQUIVO.tar.gz.enc
```

- Ensaie a restauração a cada três meses.

## 7. Rotina
| Quando | O quê |
|---|---|
| Todo dia | Cadastros pendentes, serviços em atraso, ocorrências, repasses |
| Toda semana | Conciliação, cópia de segurança, contatos |
| Todo mês | Relatório, acessos da Equipe, auditoria, Security Advisor, `npm audit` |

## Se houver suspeita de acesso indevido
1. Em **Equipe**, retire o acesso: as sessões caem na hora.
2. Troque as chaves no Supabase e na Vercel.
3. Consulte **Auditoria** e guarde os registros.
4. Fale com o advogado: vazamento de dados pessoais pode exigir aviso à ANPD e às pessoas.
