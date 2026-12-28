# MLOG – Soluções que Conectam

Plataforma que conecta empresas com carga a motoristas e ajudantes. Next.js, Tailwind e Supabase.

## O que já funciona
- Site público com formulário de contato
- Login, convite de equipe e recuperação de senha
- Painel MLOG: dashboard, contatos do site e regras comerciais com simulador
- Cadastros: criação de conta, empresas, profissionais, veículos, documentos privados, análise e conta de recebimento cifrada (`20261224000500_registrations.sql`)
- Serviços: publicação, candidatura, convite, aceite, início, comprovante, confirmação com nota, cancelamento, ocorrências e liberação do valor (`20261224000700_services.sql`)
- MotoristaLog: ofertas no celular, instalável pela tela inicial
- Repasses por serviço, conciliação com OFX ou CSV, relatórios e exportação para Excel e PDF (`20261224000800_payouts_reports.sql`)
- Segurança: duas etapas obrigatórias para a equipe (exigidas também no banco), equipe, auditoria, política de conteúdo e permissões mínimas (`20261224000900_hardening.sql`)
- Lançamento, cópias de segurança e rotina: [docs/lancamento.md](docs/lancamento.md)
- Financeiro: depósito, devolução, bloqueio, estorno e extratos geral, por empresa e por motorista (`20261224000600_statement.sql`)
- Base financeira no modelo de créditos: depósito, reserva, confirmação, liberação, bloqueio, cancelamento e estorno (`20261224000400_finance.sql`)
- Banco completo, com isolamento por empresa, livro-razão imutável e auditoria

- Contratos: termos em `src/lib/contract-draft.ts`, contrato de cada serviço na migração `20261229000100_service_contract.sql` e minutas ainda não oferecidas em `docs/minuta-*.txt`
- Carteira pré-paga, simulador e como ligar o parceiro financeiro: [docs/carteira.md](docs/carteira.md)

## Rodar no computador
Requer Node 22 e Docker.

    npm install
    npm run db:start
    cp .env.example .env.local   # preencha com: npx supabase status
    npm run admin:invite -- email@exemplo.com "Nome" admin
    npm run dev

O convite local aparece em http://127.0.0.1:54324.

## Testes
    npm run test:db                    # permissões e livro-razão
    npm run build && npm run test:e2e  # telas, só no Supabase local

## Organização
- `src/app/(site)` site, `(auth)` acesso, `admin` painel
- `src/lib/auth.ts` exige perfil em cada tela e ação
- `src/lib/brand.ts` nome do aplicativo; `src/components/logo.tsx` logo provisória
- `supabase/migrations` banco; `supabase/tests` testes de permissão

## Regras
- Permissão fica no banco (RLS). A tela só complementa.
- Dinheiro em centavos inteiros.
- Livro-razão não se edita: corrige-se com estorno.
- Serviços e lançamentos não têm escrita direta. Lançamentos passam só por `private.post`.
- `SUPABASE_SECRET_KEY` só em scripts, nunca em telas.
- Dados de teste nunca vão para produção.

## Produção
1. Crie o projeto no Supabase (São Paulo) e rode `npx supabase link` e `npx supabase db push`.
2. Desative cadastro público no Auth, exija senha de 10 caracteres com letras e números, configure SMTP e copie os modelos de `supabase/templates`.
3. Na Vercel, configure as variáveis públicas de `.env.example`.
