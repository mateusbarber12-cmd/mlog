-- Rodar com: npm run test:db  (tudo é desfeito no final)
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(29);
-- Usuários: 1 admin, 2 operação, 3 financeiro, 4 empresa A, 5 empresa B, 6 profissional
insert into auth.users (id, email) select ('00000000-0000-0000-0000-00000000000' || i)::uuid, 'u' || i || '@teste.local'
from generate_series(1, 6) i;
select is((select count(*)::int from profiles where id::text like '00000000-0000-0000-0000-%'), 6, 'perfil criado com o usuário');
insert into staff_roles values ('00000000-0000-0000-0000-000000000001', 'admin'),
  ('00000000-0000-0000-0000-000000000002', 'operations'), ('00000000-0000-0000-0000-000000000003', 'finance');
insert into companies (id, legal_name, cnpj, status) values
  ('a0000000-0000-0000-0000-000000000000', 'Teste A', '11111111000101', 'approved'),
  ('b0000000-0000-0000-0000-000000000000', 'Teste B', '12ABC34501DE35', 'pending');
insert into company_members values ('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000004'),
  ('b0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000005');
insert into professionals (id, user_id, kinds, full_name, cpf, status) values
  ('c0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000006', '{driver}', 'Teste P', '00000000191', 'approved');
insert into payment_accounts (professional_id, holder_name, details_encrypted, masked)
  values ('c0000000-0000-0000-0000-000000000000', 'Teste P', '\x00', '***1');
insert into services (id, company_id, modality_id, origin, origin_region_id, starts_at, unit_price_cents, professional_id, status)
select 'd0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', m.id, 'Teste', r.id, now(), 50000,
  'c0000000-0000-0000-0000-000000000000', 'awaiting_payment'
from (select min(id) id from service_modalities) m, (select min(id) id from regions) r;
insert into service_financials values ('d0000000-0000-0000-0000-000000000000', 50000, 5000, 50000, 55000, '{}');
insert into ledger_accounts (kind, company_id) values ('company_receivable', 'a0000000-0000-0000-0000-000000000000');
insert into ledger_accounts (kind, professional_id) values ('professional_payable', 'c0000000-0000-0000-0000-000000000000');
create function pg_temp.acc(k ledger_account_kind) returns bigint language sql as $$ select id from public.ledger_accounts where kind = k limit 1 $$;
insert into ledger_transactions (id, kind, service_id, description) values
  ('e0000000-0000-0000-0000-000000000000', 'service_confirmed', 'd0000000-0000-0000-0000-000000000000', 'teste');
insert into ledger_entries (transaction_id, account_id, direction, amount_cents) values
  ('e0000000-0000-0000-0000-000000000000', pg_temp.acc('company_receivable'), 'debit', 55000),
  ('e0000000-0000-0000-0000-000000000000', pg_temp.acc('professional_payable'), 'credit', 50000),
  ('e0000000-0000-0000-0000-000000000000', pg_temp.acc('mlog_fee_revenue'), 'credit', 5000);
select lives_ok('set constraints all immediate', 'R$ 550 = R$ 500 + R$ 50 fecha');
set constraints all deferred;
select throws_ok($$ do $x$ begin
  insert into public.ledger_transactions (id, kind, description) values ('f0000000-0000-0000-0000-000000000000', 'credit_added', 'x');
  insert into public.ledger_entries (transaction_id, account_id, direction, amount_cents)
    select 'f0000000-0000-0000-0000-000000000000', id, 'debit', 100 from public.ledger_accounts where kind = 'mlog_bank';
  set constraints all immediate; end $x$ $$, null, null, 'lançamento desequilibrado é recusado');
select throws_ok($$ do $x$ begin insert into public.ledger_transactions (kind, description) values ('credit_added', 'x');
  set constraints all immediate; end $x$ $$, null, null, 'lançamento vazio é recusado');
select throws_ok('update ledger_entries set amount_cents = 1', 'P0001', null, 'livro-razão não aceita edição');
select throws_ok('delete from ledger_transactions', 'P0001', null, 'livro-razão não aceita exclusão');
select throws_ok('truncate ledger_entries', 'P0001', null, 'livro-razão não aceita limpeza');
select throws_ok('delete from audit_log', 'P0001', null, 'auditoria não aceita exclusão');

create function pg_temp.login(i int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || i, 'role', 'authenticated')::text, true) $$;
grant usage on schema extensions to authenticated, anon;
set local role authenticated;
select pg_temp.login(4);
select results_eq('select legal_name from companies', array['Teste A'], 'empresa A só vê a si mesma');
select is((select count(*)::int from services), 1, 'empresa A vê seu serviço');
select is((select count(*)::int from service_financials), 1, 'empresa A vê sua taxa');
select is((select count(*)::int from professionals), 0, 'empresa não vê CPF de profissionais');
select is((select count(*)::int from payment_accounts), 0, 'empresa não vê dados bancários');
select is((select count(*)::int from ledger_entries), 1, 'empresa vê só a própria linha do lançamento');
select throws_ok('select admin_dashboard()', '42501', null, 'empresa não acessa o painel');
select throws_ok($$ insert into staff_roles values ('00000000-0000-0000-0000-000000000004', 'admin') $$, '42501', null, 'empresa não vira administradora');
select throws_ok($$ insert into companies (legal_name, cnpj) values ('X', '11111111000199') $$, '42501', null, 'empresa não cria empresa');
select is_empty($$ update companies set status = 'approved' returning 1 $$, 'empresa não altera o próprio status');
select pg_temp.login(5);
select results_eq('select legal_name from companies', array['Teste B'], 'empresa B só vê a si mesma');
select is((select count(*)::int from services) + (select count(*)::int from ledger_entries) + (select count(*)::int from ledger_transactions), 0, 'empresa B não vê nada da A');
select pg_temp.login(6);
select is((select count(*)::int from service_financials), 0, 'profissional não vê a taxa');
select is((select count(*)::int from ledger_entries), 1, 'profissional vê só o próprio crédito');
select pg_temp.login(2);
select is((admin_dashboard() -> 'finance')::text, 'null', 'operação não vê financeiro');
select is((select count(*)::int from payment_accounts), 0, 'operação não vê dados bancários');
select pg_temp.login(1);
select is((admin_dashboard() #>> '{finance,gross_cents}')::int, 55000, 'bruto movimentado = 550');
select is((admin_dashboard() #>> '{finance,fee_cents}')::int, 5000, 'receita MLOG = 50');
select is((admin_dashboard() #>> '{finance,pending_cents}')::int, 55000, 'pendente = 550');
reset role; set local role anon;
select throws_ok('select * from companies', '42501', null, 'visitante não lê tabelas');
select lives_ok($$ select submit_contact_request('company', 'Teste', 't@teste.local', '71999990000') $$, 'visitante envia contato');
reset role;
select * from finish();
rollback;
