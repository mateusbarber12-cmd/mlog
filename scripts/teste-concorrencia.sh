#!/usr/bin/env bash
# Duas conexões de verdade ao mesmo tempo, no banco local. Confere que o mesmo saldo não paga duas contratações, dois reembolsos nem dois pagamentos.
set -euo pipefail
db() { docker exec -i supabase_db_mlog psql -U postgres -At -q -v ON_ERROR_STOP=1 "$@"; }
C=$(cat /proc/sys/kernel/random/uuid); P1=$(cat /proc/sys/kernel/random/uuid); P2=$(cat /proc/sys/kernel/random/uuid); U=$(cat /proc/sys/kernel/random/uuid); S1=$(cat /proc/sys/kernel/random/uuid); S2=$(cat /proc/sys/kernel/random/uuid)
clean() { db >/dev/null <<SQL
set session_replication_role = replica;
create temp table t as select distinct e.transaction_id id from ledger_entries e join ledger_accounts a on a.id = e.account_id where a.company_id = '$C' or a.professional_id in ('$P1', '$P2');
delete from partner_attempts where operation_id in (select id from partner_operations where company_id = '$C' or professional_id in ('$P1', '$P2')); delete from partner_events where operation_id in (select id from partner_operations where company_id = '$C' or professional_id in ('$P1', '$P2'));
delete from partner_operations where company_id = '$C' or professional_id in ('$P1', '$P2'); delete from refund_history where refund_id in (select id from refund_requests where company_id = '$C'); delete from refund_requests where company_id = '$C'; delete from company_accounts where company_id = '$C';
delete from payout_services where transaction_id in (select id from t); delete from payments where transaction_id in (select id from t); delete from ledger_entries where transaction_id in (select id from t); delete from ledger_transactions where id in (select id from t);
delete from ledger_accounts where company_id = '$C' or professional_id in ('$P1', '$P2'); delete from service_status_history where service_id in ('$S1', '$S2'); delete from service_applications where service_id in ('$S1', '$S2'); delete from notifications where service_id in ('$S1', '$S2');
delete from service_financials where service_id in ('$S1', '$S2'); delete from services where company_id = '$C'; delete from professional_regions where professional_id in ('$P1', '$P2'); delete from payment_accounts where professional_id in ('$P1', '$P2'); delete from professionals where id in ('$P1', '$P2');
delete from company_members where company_id = '$C'; delete from companies where id = '$C'; delete from staff_roles where user_id = '$U'; delete from profiles where id = '$U'; delete from auth.users where id = '$U';
SQL
}
trap clean EXIT
cpf() { python3 -c "
import random
d=[random.randrange(10) for _ in range(9)]
for n in (9,10): d.append(sum(x*(n+1-i) for i,x in enumerate(d))*10%11%10)
print(''.join(map(str,d)))"; }
db >/dev/null <<SQL
insert into auth.users (id, email) values ('$U', '$U@teste.local');
insert into companies (id, legal_name, cnpj, status, is_test) values ('$C', 'Concorrência Teste', '$(printf 'C%011d' $((RANDOM * RANDOM)))00', 'approved', true);
insert into company_members (company_id, user_id) values ('$C', '$U');
insert into professionals (id, kinds, full_name, cpf, status, is_test) values ('$P1', '{helper}', 'Concorrência 1', '$(cpf)', 'approved', true), ('$P2', '{helper}', 'Concorrência 2', '$(cpf)', 'approved', true);
insert into professional_regions select p, r.id from unnest(array['$P1', '$P2']::uuid[]) p, regions r where r.city = 'Salvador';
insert into services (id, company_id, modality_id, origin, origin_region_id, starts_at, due_at, unit_price_cents) select s, '$C', (select id from service_modalities where worker_kind = 'helper' order by id limit 1), 'Teste', (select id from regions where city = 'Salvador'), now() + interval '1 day', now() + interval '2 days', 1000000 from unnest(array['$S1', '$S2']::uuid[]) s;
select private.price_service('$S1'), private.price_service('$S2');
select private.post_deposit('$C', (select total_cents * 3 / 2 from service_financials where service_id = '$S1'), current_date, 'simulado', gen_random_uuid(), 'simulador');
SQL
login="select set_config('request.jwt.claims', '{\"sub\":\"$U\",\"role\":\"authenticated\",\"aal\":\"aal2\"}', false); set role authenticated;"
# Roda dois comandos em conexões separadas; a primeira segura a transação aberta por 1 segundo.
race() { local a b; (echo "$login begin; $1; select pg_sleep(1); commit;" | db >"$T/a" 2>&1 && echo ok >>"$T/r" || true) & sleep 0.3; (echo "$login $2;" | db >"$T/b" 2>&1 && echo ok >>"$T/r" || true) & wait; }
check() { [ "$2" = "$3" ] && echo "ok - $1" || { echo "falhou - $1: $2, esperado $3"; cat "$T/a" "$T/b"; exit 1; }; }
T=$(mktemp -d); touch "$T/r"
race "select choose_professional('$S1', '$P1')" "select choose_professional('$S2', '$P2')"
check "duas contratações com saldo para uma: só uma passa" "$(wc -l <"$T/r")" 1
grep -q wallet_low "$T/a" "$T/b" && echo "ok - a outra recebe aviso de saldo insuficiente"
check "saldo não fica negativo" "$(echo "select bool_and(private.balance(id) >= 0) from ledger_accounts where company_id = '$C'" | db)" t
echo "$login select save_company_account('email', 'teste@teste.local');" | db >/dev/null
F=$(echo "$login select (wallet('$C') ->> 'available');" | db | tail -1); : >"$T/r"
race "select request_refund($F, gen_random_uuid())" "select request_refund($F, gen_random_uuid())"
check "dois reembolsos do saldo inteiro: só um passa" "$(wc -l <"$T/r")" 1
echo "insert into staff_roles values ('$U', 'finance'); $login select review_company_account((select id from company_accounts where company_id = '$C'), true); select review_refund(id, 'approve'), review_refund(id, 'process') from refund_requests where company_id = '$C';" | db >/dev/null
O=$(echo "select id from partner_operations where company_id = '$C' and kind = 'refund'" | db); : >"$T/r"
race "select simulate_partner('$O', 'succeeded')" "select simulate_partner('$O', 'succeeded')"
check "duas confirmações ao mesmo tempo: um lançamento só" "$(echo "select count(*) from ledger_transactions t join ledger_entries e on e.transaction_id = t.id join ledger_accounts a on a.id = e.account_id where a.company_id = '$C' and t.kind = 'company_refund'" | db)" 1
