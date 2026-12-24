# Supabase

This directory holds the local configuration for your Supabase project, along with the migrations, functions, and seed data you add over time. Commit it to version control, but leave out local CLI state such as `.temp/` and any file with secrets, like `functions/.env`.

Run `supabase --help` to see what the CLI can do, or read the [local development guide](https://supabase.com/docs/guides/local-development).

[Supabase](https://supabase.com) is an open source Postgres development platform.

## Produção
Cada envio para a branch `main` aplica no projeto de produção as migrações que ainda não rodaram. Por isso:
- migração já aplicada em produção não é mais editada: toda mudança vira um arquivo novo;
- faça uma cópia de segurança antes de enviar uma migração;
- as opções de login não vêm do `config.jsonc`: são ajustadas no painel, conforme `docs/lancamento.md`.
