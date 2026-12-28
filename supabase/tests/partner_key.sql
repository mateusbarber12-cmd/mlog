-- Chave do Asaas guardada pelo painel: só o administrador grava e só o servidor lê.
-- Asaas com dinheiro real: ativação, limite, pausa, chave Pix certa, cancelamento e agregado fechado.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(8);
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

delete from vault.secrets where name = 'asaas_live_key';
set local role authenticated; select pg_temp.login('a4');
select throws_ok($$ select pg_temp.ask('save_partner_key', jsonb_build_object('sealed', repeat('A', 80))) $$, '42501', null, 'financeiro não grava');
select pg_temp.login('a1');
select throws_ok($$ select save_partner_key('{}', 'x') $$, '42501', null, 'nem o administrador grava sem o servidor');
select throws_ok($$ select pg_temp.ask('save_partner_key', '{"sealed":"curta"}') $$, 'P0001', 'invalid_partner_key', 'formato');
select lives_ok($$ select pg_temp.ask('save_partner_key', jsonb_build_object('sealed', repeat('A', 80))) $$, 'administrador grava');
select lives_ok($$ select pg_temp.ask('save_partner_key', jsonb_build_object('sealed', repeat('B', 80))) $$, 'e troca');
select throws_ok($$ select partner_key('{}', 'x') $$, '42501', null, 'ninguém lê sem assinatura');
set local role anon;
select throws_ok($$ select pg_temp.ask('partner_key', '{}') $$, '42501', null, 'outro pedido assinado não serve');
select is(pg_temp.ask('partner_key', '{"purpose":"key"}'), repeat('B', 80), 'o servidor lê a última');
select * from finish();
rollback;
