-- Rodar com: npm run test:db  (tudo é desfeito no final)
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(103);
-- Ignora o que outros testes locais deixaram; o rollback do fim devolve tudo.
set local session_replication_role = replica;
do $$ declare t text; begin
  foreach t in array array['reconciliation_items', 'reconciliations', 'payments', 'payout_services', 'ledger_entries', 'ledger_transactions', 'service_financials', 'service_applications', 'service_status_history',
    'service_occurrences', 'service_proofs', 'service_compliance', 'service_reviews', 'services', 'company_members', 'company_contracts', 'payment_accounts',
    'professional_documents', 'professional_regions', 'professional_vehicles', 'vehicle_documents', 'vehicles', 'companies', 'professionals', 'contact_requests', 'minimum_rates', 'audit_log'] loop
    execute format('delete from public.%I', t);
  end loop;
end $$;
delete from ledger_accounts where company_id is not null or professional_id is not null;
delete from fee_rules where company_id is not null or modality_id is not null or vehicle_type_id is not null;
set local session_replication_role = origin;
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
from (select id from service_modalities where kind = 'freight' and unit = 'per_service') m, (select min(id) id from regions) r;
create function pg_temp.login(i int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || i, 'role', 'authenticated', 'aal', 'aal2')::text, true) $$;
create function pg_temp.bal(k ledger_account_kind) returns bigint language sql as $$
  select coalesce(sum(private.balance(id)), 0)::bigint from public.ledger_accounts where kind = k $$;
-- Fluxo do exemplo: serviço de R$ 500 com taxa de 10%
select pg_temp.login(3);
select throws_ok($$ select private.reserve_service('d0000000-0000-0000-0000-000000000000') $$, 'P0001', 'insufficient_balance', 'sem crédito não reserva');
select lives_ok($$ select record_deposit('a0000000-0000-0000-0000-000000000000', 100000, current_date, 'teste', 'f1000000-0000-0000-0000-000000000000') $$, 'financeiro registra depósito');
select throws_ok($$ select record_deposit('a0000000-0000-0000-0000-000000000000', 100000, current_date, 'teste', 'f1000000-0000-0000-0000-000000000000') $$, '23505', null, 'mesmo pedido não entra duas vezes');
select throws_ok($$ select record_deposit('a0000000-0000-0000-0000-000000000000', -1, current_date, 'teste', gen_random_uuid()) $$, null, null, 'valor negativo é recusado');
select lives_ok($$ select private.reserve_service('d0000000-0000-0000-0000-000000000000') $$, 'reserva com crédito');
select results_eq($$ select pg_temp.bal('company_credit'), pg_temp.bal('company_reserved') $$, $$ values (45000::bigint, 55000::bigint) $$, 'R$ 550 saem do crédito para a reserva');
select lives_ok($$ select private.confirm_service('d0000000-0000-0000-0000-000000000000') $$, 'confirma entrega');
select throws_ok($$ select private.confirm_service('d0000000-0000-0000-0000-000000000000') $$, 'P0001', 'invalid_stage', 'não confirma duas vezes');
select throws_ok($$ select private.cancel_service('d0000000-0000-0000-0000-000000000000', true) $$, 'P0001', 'invalid_stage', 'não cancela depois de confirmar');
select results_eq($$ select pg_temp.bal('professional_held'), pg_temp.bal('mlog_fee_revenue'), pg_temp.bal('company_reserved') $$, $$ values (50000::bigint, 5000::bigint, 0::bigint) $$, 'R$ 500 retidos, R$ 50 de taxa');
select throws_ok($$ select private.release_service('d0000000-0000-0000-0000-000000000000') $$, 'P0001', 'missing_invoice', 'não libera sem nota fiscal');
update services set professional_invoice = '1';
select lives_ok($$ select private.release_service('d0000000-0000-0000-0000-000000000000') $$, 'libera com nota fiscal');
select lives_ok($$ select set_balance_block('c0000000-0000-0000-0000-000000000000', 20000, true, 'Análise de avaria', gen_random_uuid()) $$, 'bloqueia parte do saldo');
select results_eq($$ select pg_temp.bal('professional_payable'), pg_temp.bal('professional_blocked') $$, $$ values (30000::bigint, 20000::bigint) $$, 'saldo livre e bloqueado');
select throws_ok($$ select set_balance_block('c0000000-0000-0000-0000-000000000000', 30001, true, 'Análise', gen_random_uuid()) $$, 'P0001', 'insufficient_balance', 'não bloqueia além do saldo');
select throws_ok($$ select refund_company('a0000000-0000-0000-0000-000000000000', 45001, current_date, 'x', gen_random_uuid()) $$, 'P0001', 'insufficient_balance', 'não devolve além do crédito');
select throws_ok($$ select reverse_transaction(id, 'Engano no valor') from ledger_transactions where kind = 'deposit' $$, 'P0001', 'insufficient_balance', 'não estorna depósito já usado');
select throws_ok($$ select reverse_transaction(id, 'Engano') from ledger_transactions where kind = 'reserve' $$, 'P0001', 'not_reversible', 'lançamento de serviço não tem estorno avulso');
select lives_ok($$ select record_deposit('a0000000-0000-0000-0000-000000000000', 700, current_date, 'errado', 'f2000000-0000-0000-0000-000000000000') $$, 'depósito a corrigir');
select lives_ok($$ select reverse_transaction(id, 'Valor digitado errado') from ledger_transactions where request_key = 'f2000000-0000-0000-0000-000000000000' $$, 'estorno');
select throws_ok($$ select reverse_transaction(id, 'De novo') from ledger_transactions where request_key = 'f2000000-0000-0000-0000-000000000000' $$, '23505', null, 'não estorna duas vezes');
select is(pg_temp.bal('company_credit'), 45000::bigint, 'estorno devolve o saldo anterior');
-- Cancelamento tardio com multa de 20%, sendo 75% do profissional, usando limite pós-pago
update commercial_rules set late_cancel_bp = 2000, late_cancel_professional_bp = 7500 where company_id is null;
update companies set credit_limit_cents = 10000 where id = 'a0000000-0000-0000-0000-000000000000';
insert into services (id, company_id, modality_id, origin, origin_region_id, starts_at, unit_price_cents, professional_id)
  select 'd1000000-0000-0000-0000-000000000000', company_id, modality_id, 'Teste', origin_region_id, now() + interval '2 hours', 50000, professional_id from services;
select lives_ok($$ select private.reserve_service('d1000000-0000-0000-0000-000000000000') $$, 'limite cobre a diferença');
select is(pg_temp.bal('company_credit'), -10000::bigint, 'crédito vai até o limite');
select lives_ok($$ select private.cancel_service('d1000000-0000-0000-0000-000000000000', true) $$, 'cancela fora do prazo');
select results_eq($$ select pg_temp.bal('company_credit'), pg_temp.bal('professional_payable'), pg_temp.bal('mlog_fee_revenue') $$, $$ values (35000::bigint, 37500::bigint, 7500::bigint) $$, 'multa de R$ 100 dividida em 75 e 25');
-- Extrato
create function pg_temp.st(v text, i uuid default null, k text default null) returns jsonb language sql as $$ select public.statement(v, i, current_date - 5, current_date + 5, k) $$;
select is((pg_temp.st('company', 'a0000000-0000-0000-0000-000000000000') ->> 'closing_cents')::int, 35000, 'extrato da empresa fecha com o crédito');
select is((pg_temp.st('professional', 'c0000000-0000-0000-0000-000000000000') ->> 'closing_cents')::int, 37500, 'extrato do profissional fecha com o liberado');
select is((pg_temp.st('mlog') ->> 'closing_cents')::int, 100000, 'extrato geral fecha com o caixa registrado');
select is((x ->> 'opening_cents')::int + (x ->> 'credit_cents')::int - (x ->> 'debit_cents')::int, (x ->> 'closing_cents')::int, 'anterior + créditos - débitos = final') from pg_temp.st('company', 'a0000000-0000-0000-0000-000000000000') x;
select results_eq($$ select r ->> 'gross_cents', r ->> 'fee_cents', r ->> 'net_cents', r ->> 'status' from jsonb_array_elements(pg_temp.st('company', 'a0000000-0000-0000-0000-000000000000', 'service_confirmed') -> 'rows') r $$, $$ values ('55000', '5000', '50000', 'released') $$, 'composição e situação do serviço');
select is((select count(*)::int from jsonb_array_elements(pg_temp.st('professional', 'c0000000-0000-0000-0000-000000000000') -> 'rows') r where r ->> 'fee_cents' is not null or r ->> 'gross_cents' is not null), 0, 'visão do profissional não traz a taxa');
select is((select count(*)::int from jsonb_array_elements(pg_temp.st('mlog') -> 'rows') r where r ->> 'status' = 'reversed'), 1, 'depósito estornado aparece como estornado');
select is((select (b ->> 'mlog_bank')::bigint - (b ->> 'company_credit')::bigint - coalesce((b ->> 'company_reserved')::bigint, 0) - coalesce((b ->> 'professional_held')::bigint, 0) - (b ->> 'professional_payable')::bigint - (b ->> 'professional_blocked')::bigint - (b ->> 'mlog_fee_revenue')::bigint from finance_balances('mlog') b), 0::bigint, 'caixa = soma do que é de cada um');
select throws_ok($$ select record_deposit('a0000000-0000-0000-0000-000000000000', 1, current_date + 3, 'x', gen_random_uuid()) $$, 'P0001', 'invalid_date', 'data futura é recusada');
select throws_ok($$ select record_deposit('a0000000-0000-0000-0000-000000000000', 0, current_date, 'x', gen_random_uuid()) $$, null, null, 'valor zero é recusado');
select throws_ok($$ select record_deposit('a0000000-0000-0000-0000-000000000000', null, current_date, 'x', gen_random_uuid()) $$, null, null, 'valor vazio é recusado');
-- Taxas: a mais específica vence
insert into fee_rules (modality_id, percent_bp) select id, 2000 from service_modalities where kind = 'driver_daily';
insert into fee_rules (modality_id, percent_bp, monthly_units_from) select id, 1500, 100 from service_modalities where kind = 'driver_daily';
insert into fee_rules (company_id, percent_bp, min_cents) values ('b0000000-0000-0000-0000-000000000000', 500, 3000);
insert into minimum_rates (modality_id, minimum_cents) select id, 20000 from service_modalities where kind = 'driver_daily';
create function pg_temp.q(units int, company uuid, vol int, price bigint default 25000) returns jsonb language sql as $$
  select public.quote_service((select id from public.service_modalities where kind = 'driver_daily'), price, units, company, p_monthly_units => vol) $$;
select is((pg_temp.q(5, null, 5) ->> 'fee_cents')::int, 25000, 'modalidade: 20% de 5 diárias de R$ 250');
select is((pg_temp.q(5, null, 100) ->> 'fee_cents')::int, 18750, 'faixa de volume: 15%');
select is((pg_temp.q(1, 'b0000000-0000-0000-0000-000000000000', 100) ->> 'fee_cents')::int, 3000, 'empresa vence, com taxa mínima');
select is((pg_temp.q(1, null, 1, 19999) ->> 'below_minimum')::boolean, true, 'abaixo do valor mínimo');
set constraints all immediate; set constraints all deferred;
select throws_ok($$ do $x$ begin
  insert into public.ledger_transactions (id, kind, description) values ('f0000000-0000-0000-0000-000000000000', 'deposit', 'x');
  insert into public.ledger_entries (transaction_id, account_id, direction, amount_cents)
    select 'f0000000-0000-0000-0000-000000000000', id, 'debit', 100 from public.ledger_accounts where kind = 'mlog_bank';
  set constraints all immediate; end $x$ $$, null, null, 'lançamento desequilibrado é recusado');
select throws_ok($$ do $x$ begin insert into public.ledger_transactions (kind, description) values ('deposit', 'x');
  set constraints all immediate; end $x$ $$, null, null, 'lançamento vazio é recusado');
select throws_ok('update ledger_entries set amount_cents = 1', 'P0001', null, 'livro-razão não aceita edição');
select throws_ok('delete from ledger_transactions', 'P0001', null, 'livro-razão não aceita exclusão');
select throws_ok('truncate ledger_entries', 'P0001', null, 'livro-razão não aceita limpeza');
select throws_ok('delete from audit_log', 'P0001', null, 'auditoria não aceita exclusão');

grant usage on schema extensions to authenticated, anon;
set local role authenticated;
select pg_temp.login(4);
select results_eq('select legal_name from companies', array['Teste A'], 'empresa A só vê a si mesma');
select is((select count(*)::int from services), 2, 'empresa A vê seus serviços');
select is((select count(*)::int from service_financials), 2, 'empresa A vê sua taxa');
select is((select count(*)::int from professionals), 0, 'empresa não vê CPF de profissionais');
select is((select count(*)::int from payment_accounts), 0, 'empresa não vê dados bancários');
select is((select count(distinct a.company_id)::int from ledger_entries e left join ledger_accounts a on a.id = e.account_id where a.company_id is null), 0, 'empresa vê só as próprias linhas');
select throws_ok($$ select record_deposit('a0000000-0000-0000-0000-000000000000', 100, current_date, 'x', gen_random_uuid()) $$, '42501', null, 'empresa não lança o próprio crédito');
select lives_ok($$ select statement('company', 'a0000000-0000-0000-0000-000000000000', current_date, current_date) $$, 'empresa abre o próprio extrato');
select throws_ok($$ select statement('company', 'b0000000-0000-0000-0000-000000000000', current_date, current_date) $$, '42501', null, 'empresa não abre extrato de outra');
select throws_ok($$ select statement('mlog', null, current_date, current_date) $$, '42501', null, 'empresa não abre o extrato geral');
select throws_ok($$ select finance_balances('professional', 'c0000000-0000-0000-0000-000000000000') $$, '42501', null, 'empresa não vê saldo de profissional');
select throws_ok($$ select finance_holders('company') $$, '42501', null, 'empresa não lista saldos');
select throws_ok($$ select private.confirm_service('d0000000-0000-0000-0000-000000000000') $$, '42501', null, 'etapas financeiras não são chamadas por fora');
select throws_ok($$ select quote_service(1, 100, 1, 'b0000000-0000-0000-0000-000000000000') $$, '42501', null, 'empresa não simula taxa de outra');
select is((select count(*)::int from fee_rules), 0, 'empresa A não vê taxa negociada pela B');
select throws_ok('select admin_dashboard()', '42501', null, 'empresa não acessa o painel');
select throws_ok($$ insert into staff_roles values ('00000000-0000-0000-0000-000000000004', 'admin') $$, '42501', null, 'empresa não vira administradora');
select throws_ok($$ insert into companies (legal_name, cnpj) values ('X', '11111111000199') $$, '42501', null, 'empresa não cria empresa');
select throws_ok($$ update companies set status = 'approved' $$, '42501', null, 'empresa não altera o próprio status');
select pg_temp.login(5);
select results_eq('select legal_name from companies', array['Teste B'], 'empresa B só vê a si mesma');
select is((select count(*)::int from services) + (select count(*)::int from ledger_entries) + (select count(*)::int from ledger_transactions), 0, 'empresa B não vê nada da A');
select pg_temp.login(6);
select is((select count(*)::int from service_financials), 0, 'profissional não vê a taxa');
select is((select count(*)::int from ledger_entries e left join ledger_accounts a on a.id = e.account_id where a.professional_id is null), 0, 'profissional vê só as próprias linhas');
select pg_temp.login(2);
select is((admin_dashboard() -> 'finance')::text, 'null', 'operação não vê financeiro');
select is((select count(*)::int from payment_accounts), 0, 'operação não vê dados bancários');
select pg_temp.login(1);
select is((admin_dashboard() #>> '{finance,gross_cents}')::int, 55000, 'bruto movimentado = 550');
select is((admin_dashboard() #>> '{finance,fee_cents}')::int, 7500, 'receita MLOG = 50 de taxa + 25 de multa');
select is((admin_dashboard() #>> '{finance,credit_cents}')::int, 35000, 'crédito das empresas');
select is((admin_dashboard() #>> '{finance,pending_cents}')::int, 57500, 'a repassar aos profissionais');
select throws_ok('update fee_rules set percent_bp = 1', '42501', null, 'taxa registrada não é editada');
select lives_ok('update fee_rules set active = false where percent_bp = 500', 'administrador encerra taxa');
select throws_ok($$ select private.post('deposit', 'direto', '[]') $$, '42501', null, 'nem administrador grava direto no livro');
select throws_ok($$ delete from audit_log $$, '42501', null, 'auditoria não é apagada pela API');
select throws_ok($$ insert into staff_roles values ('00000000-0000-0000-0000-000000000002', 'admin') $$, '42501', null, 'papel só muda pela função');
-- Equipe e duas etapas
select is(jsonb_array_length(list_staff()) >= 3, true, 'administrador lista a equipe');
select throws_ok($$ select set_staff_role('u2@teste.local', 'finance') $$, 'P0001', 'user_not_found', 'e-mail não confirmado não entra');
reset role; update auth.users set email_confirmed_at = now() where email like 'u_@teste.local'; set local role authenticated;
select throws_ok($$ select set_staff_role('u1@teste.local', 'finance') $$, 'P0001', 'own_access', 'ninguém muda o próprio papel');
select throws_ok($$ select set_staff_role('u4@teste.local', 'finance') $$, 'P0001', 'has_profile', 'conta de empresa não vira equipe');
select lives_ok($$ select set_staff_role('U2@teste.local', 'finance') $$, 'troca o papel');
select is((select string_agg(role::text, ',') from staff_roles where user_id = '00000000-0000-0000-0000-000000000002'), 'finance', 'fica só o papel novo');
select is((list_audit('staff_roles') -> 0 ->> 'action'), 'insert', 'mudança de papel fica na auditoria');
select lives_ok($$ select reset_staff_two_steps('00000000-0000-0000-0000-000000000002') $$, 'refaz duas etapas');
select lives_ok($$ select remove_staff('00000000-0000-0000-0000-000000000002') $$, 'retira da equipe');
select throws_ok($$ select remove_staff('00000000-0000-0000-0000-000000000001') $$, 'P0001', 'own_access', 'não retira a si mesmo');
select pg_temp.login(2);
select is((select count(*)::int from companies), 0, 'quem saiu perde o acesso na hora');
select pg_temp.login(3);
select throws_ok($$ select list_staff() $$, '42501', null, 'financeiro não vê a equipe');
select throws_ok($$ select list_audit() $$, '42501', null, 'financeiro não vê a auditoria');
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000001", "role": "authenticated", "aal": "aal1"}', true);
select is((select count(*)::int from companies), 0, 'só com a senha, o administrador não lê dados');
select throws_ok($$ select list_staff() $$, '42501', null, 'nem usa as funções');
select is((select count(*)::int from staff_roles where user_id = '00000000-0000-0000-0000-000000000001'), 1, 'mas o site sabe que precisa pedir o código');
reset role; set local role anon;
select throws_ok('select * from companies', '42501', null, 'visitante não lê tabelas');
select lives_ok($$ select submit_contact_request('company', 'Teste', 't@teste.local', '71999990000') $$, 'visitante envia contato');
select lives_ok($$ select submit_quote_request('Teste', 'q@teste.local', '71999990000', 'Empresa', 'Salvador', '{Limpeza e serviços gerais}', 5, 'Segunda a sexta', 'O quanto antes') $$, 'visitante pede cotação');
select throws_ok($$ select submit_quote_request('Teste', 'q@teste.local', '71999990000', 'Empresa', 'Salvador', '{}', 5, 'x', 'y') $$, '23514', null, 'cotação exige serviço');
select throws_ok($$ select submit_quote_request('Teste', 'q@teste.local', '71999990000', '', 'Salvador', '{a}', 5, 'x', 'y') $$, '23514', null, 'cotação exige empresa');
reset role;
select * from finish();
rollback;
