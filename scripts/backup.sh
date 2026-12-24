#!/usr/bin/env bash
# Cópia de segurança cifrada: dados do banco, chave das contas de recebimento e documentos.
# Uso: npm run backup            (variáveis em .env.backup; veja docs/lancamento.md)
set -euo pipefail
: "${DATABASE_URL:?Informe DATABASE_URL}" "${NEXT_PUBLIC_SUPABASE_URL:?}" "${SUPABASE_SECRET_KEY:?}" "${BACKUP_PASSWORD:?Informe BACKUP_PASSWORD}"
[ ${#BACKUP_PASSWORD} -ge 16 ] || { echo "Use uma senha de backup com 16 caracteres ou mais."; exit 1; }
umask 077
cd "$(dirname "$0")/.."
image="${POSTGRES_IMAGE:-postgres:17-alpine}"
work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
pg() { docker run --rm -i --network host -e DATABASE_URL --entrypoint sh "$image" -c "$1"; }

# Contas de acesso e tabelas da MLOG. Sessões e links temporários ficam de fora.
pg 'pg_dump "$DATABASE_URL" --data-only --no-owner --no-privileges -t "public.*" -t auth.users -t auth.identities -t auth.mfa_factors' > "$work/dados.sql"
pg 'psql "$DATABASE_URL" -At -v ON_ERROR_STOP=1 -c "select decrypted_secret from vault.decrypted_secrets where name = '"'payment_accounts_key'"'"' > "$work/chave.txt"
[ -s "$work/chave.txt" ] || { echo "A chave das contas de recebimento não foi encontrada."; exit 1; }
node scripts/storage-copy.mjs download "$work/documentos"

mkdir -p backups
file="backups/mlog-$(date -u +%Y%m%d-%H%M%S).tar.gz.enc"
tar -C "$work" -czf - . | openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:BACKUP_PASSWORD -out "$file"
echo "Cópia criada: $file ($(du -h "$file" | cut -f1)). Guarde fora deste computador."
