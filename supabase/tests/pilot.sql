-- Piloto: só a empresa escolhida, com limite no total e sem afirmar validações.
-- Asaas com dinheiro real: ativação, limite, pausa, chave Pix certa, cancelamento e agregado fechado.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(19);
grant usage on schema extensions to anon, authenticated;
update partner_operations set status = 'cancelled' where status in ('pending', 'processing'); -- sobras locais
update payment_settings set partner_name = null, manual_enabled = false, provider = null, test_provider = null;
delete from vault.secrets where name = 'partner_webhook_key';
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'pa@teste.local'), ('00000000-0000-0000-0000-0000000000a2', 'pb@teste.local'), ('00000000-0000-0000-0000-0000000000a3', 'pc@teste.local'), ('00000000-0000-0000-0000-0000000000a4', 'pd@teste.local');
insert into staff_roles values ('00000000-0000-0000-0000-0000000000a1', 'admin'), ('00000000-0000-0000-0000-0000000000a4', 'finance');
insert into companies (id, legal_name, cnpj, status, is_test) values ('a1000000-0000-0000-0000-000000000000', 'Teste', 'TESTE900000001', 'approved', true), ('a2000000-0000-0000-0000-000000000000', 'Real', '11444777000161', 'approved', false);
insert into company_members (company_id, user_id) values ('a1000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a2'), ('a2000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a3');
create function pg_temp.login(i text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000' || i, 'role', 'authenticated', 'aal', 'aal2')::text, true) $$;
create function pg_temp.body(b jsonb, at timestamptz default now()) returns text language sql as $$ select (jsonb_build_object('provider', 'asaas', 'sent_at', at) || b)::text $$;
create function pg_temp.sig(b text) returns text language sql as $$ select encode(extensions.hmac(b, 'chave-de-teste', 'sha256'), 'hex') $$;
create function pg_temp.ask(f text, b jsonb) returns text language plpgsql as $$ declare t text := pg_temp.body(b); r text; begin execute format('select public.%I($1, $2)::text', f) into r using t, pg_temp.sig(t); return r; end $$;
create temp table op (id uuid); grant all on op to anon, authenticated;

set local session_replication_role = replica; truncate contract_versions cascade; set local session_replication_role = origin;
select vault.create_secret('chave-de-teste', 'partner_webhook_key');
insert into professionals (id, kinds, full_name, cpf, status) values ('a3000000-0000-0000-0000-000000000000', '{helper}', 'Ajudante', '52998224725', 'approved');
insert into payment_accounts (id, professional_id, holder_name, details_encrypted, masked) values ('a4000000-0000-0000-0000-000000000000', 'a3000000-0000-0000-0000-000000000000', 'Ajudante', extensions.pgp_sym_encrypt('{"document":"52998224725","pix_type":"phone","pix_key":"71999990000"}', private.payment_key()), '•••• 0000');
insert into company_accounts (id, company_id, holder_name, pix_type, masked, status, details_encrypted) values ('a5000000-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000000', 'Real', 'cnpj', '•••• 0161', 'approved', extensions.pgp_sym_encrypt('{"document":"11444777000161","pix_type":"cnpj","pix_key":"11444777000161"}', private.payment_key()));
create temp table svc as select gen_random_uuid() id;
insert into services (id, company_id, modality_id, origin, origin_region_id, starts_at, due_at, unit_price_cents, units, notes) select (select id from svc), 'a2000000-0000-0000-0000-000000000000', (select min(id) from service_modalities where kind = 'helper_daily'), 'Rua', (select min(id) from regions), now() + interval '1 day', now() + interval '2 days', 10000, 1, 'x';

insert into companies (id, legal_name, cnpj, status, is_test) values ('a9000000-0000-0000-0000-000000000000', 'Fora', '12ABC34501DE35', 'approved', false);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a9', 'fora@teste.local'); insert into company_members (company_id, user_id) values ('a9000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a9');
set local role authenticated; select pg_temp.login('a4');
select throws_ok($$ select start_pilot('a2000000-0000-0000-0000-000000000000', 10000, 15000, true, true) $$, '42501', null, 'só o administrador liga');
select pg_temp.login('a1');
select throws_ok($$ select start_pilot('a2000000-0000-0000-0000-000000000000', 10000, 15000, true, false) $$, 'P0001', 'pilot_ack', 'exige assumir');
select throws_ok($$ select start_pilot('a1000000-0000-0000-0000-000000000000', 10000, 15000, true, true) $$, 'P0001', 'pilot_company', 'conta de teste não entra');
select throws_ok($$ select start_pilot('a2000000-0000-0000-0000-000000000000', 10000, 9000, true, true) $$, 'P0001', 'pilot_amount', 'total menor que um depósito');
select lives_ok($$ select start_pilot('a2000000-0000-0000-0000-000000000000', 10000, 15000, true, true) $$, 'liga o piloto sem contrato publicado');
select throws_ok($$ select start_pilot('a2000000-0000-0000-0000-000000000000', 10000, 15000, true, true) $$, 'P0001', 'request_changed', 'não liga duas vezes');
select pg_temp.login('a9');
select is(can_publish('a9000000-0000-0000-0000-000000000000'), false, 'empresa de fora não publica');
select throws_ok($$ select request_credit(5000, current_date + 1) $$, 'P0001', 'partner_missing', 'nem deposita');
select is((select count(*)::int from pilot_companies), 0, 'nem vê a lista');
select pg_temp.login('a3');
select is(can_publish('a2000000-0000-0000-0000-000000000000'), true, 'a escolhida publica');
select throws_ok($$ select request_credit(10001, current_date + 1) $$, 'P0001', 'deposit_limit', 'limite por depósito');
select lives_ok($$ select request_credit(10000, current_date + 1) $$, 'deposita');
select throws_ok($$ select request_credit(5001, current_date + 1) $$, 'P0001', 'pilot_limit', 'limite do total');
select lives_ok($$ select request_credit(5000, current_date + 1, 'boleto') $$, 'até o limite, também por boleto');
select throws_ok($$ select set_pilot_company('a2000000-0000-0000-0000-000000000000', false) $$, '42501', null, 'empresa não muda a lista');
select pg_temp.login('a1');
select lives_ok($$ select set_pilot_limits(false, 10000, 30000, false) $$, 'administrador muda limites');
select lives_ok($$ select set_pilot_company('a2000000-0000-0000-0000-000000000000', false) $$, 'retira a empresa');
select pg_temp.login('a3');
select throws_ok($$ select request_credit(5000, current_date + 1) $$, 'P0001', 'partner_missing', 'retirada, não deposita mais');
reset role;
select is(private.money_mode(false), 'live', 'o que já entrou continua podendo ser pago');
select * from finish();
rollback;
