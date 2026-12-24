#!/usr/bin/env bash
# Restaura uma cópia em um projeto Supabase NOVO, com as migrações aplicadas e sem usuários.
# Uso: npm run restore -- backups/arquivo.tar.gz.enc
set -euo pipefail
: "${DATABASE_URL:?Informe DATABASE_URL}" "${NEXT_PUBLIC_SUPABASE_URL:?}" "${SUPABASE_SECRET_KEY:?}" "${BACKUP_PASSWORD:?Informe BACKUP_PASSWORD}"
file="${1:?Informe o arquivo da cópia}"
umask 077
file="$(realpath "$file")"; cd "$(dirname "$0")/.."
image="${POSTGRES_IMAGE:-postgres:17-alpine}"
work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
sql() { docker run --rm -i --network host -e DATABASE_URL --entrypoint sh "$image" -c 'psql "$DATABASE_URL" -q -At -v ON_ERROR_STOP=1 --single-transaction'; }

[ "$(echo "select count(*) from auth.users" | sql)" = 0 ] || { echo "Este projeto já tem usuários. A restauração só roda em um projeto vazio."; exit 1; }
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass env:BACKUP_PASSWORD -in "$file" | tar -C "$work" -xzf -

# Os gatilhos ficam desligados só nesta transação: os dados já foram validados na origem.
{
  echo "set session_replication_role = replica;"
  echo "do \$\$ declare t text; begin for t in select tablename from pg_tables where schemaname = 'public' loop execute format('delete from public.%I', t); end loop; end \$\$;"
  cat "$work/dados.sql"
  echo "select vault.update_secret((select id from vault.secrets where name = 'payment_accounts_key'), '$(cat "$work/chave.txt")');"
} | sql > /dev/null
node scripts/storage-copy.mjs upload "$work/documentos"

# Confere o que não pode estar errado: débitos iguais a créditos, vínculos e leitura das contas de recebimento.
sql <<'Q'
do $$ declare n bigint; begin
  select count(*) into n from (select transaction_id from public.ledger_entries group by 1 having sum(case direction when 'debit' then amount_cents else -amount_cents end) <> 0) x;
  if n > 0 then raise exception 'Restauração com % lançamentos desequilibrados', n; end if;
  select count(*) into n from public.profiles p where not exists (select 1 from auth.users u where u.id = p.id);
  if n > 0 then raise exception 'Restauração com % perfis sem conta', n; end if;
  perform extensions.pgp_sym_decrypt(details_encrypted, (select decrypted_secret from vault.decrypted_secrets where name = 'payment_accounts_key')) from public.payment_accounts;
end $$;
select 'Restaurado: ' || (select count(*) from auth.users) || ' contas, ' || (select count(*) from public.services) || ' serviços, ' || (select count(*) from public.ledger_transactions) || ' lançamentos.';
Q
