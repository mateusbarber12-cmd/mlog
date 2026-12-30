-- Carteira pré-paga: os 14 casos pedidos, permissões e separação entre teste e real.
begin;
set local timezone to 'America/Bahia';
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(97);
grant usage on schema extensions to authenticated;
set local session_replication_role = replica;
truncate contract_versions cascade;
delete from reconciliation_items; delete from reconciliations; delete from payments; delete from payout_services; delete from ledger_entries; delete from ledger_transactions; delete from ledger_accounts where company_id is not null or professional_id is not null;
delete from notifications; delete from partner_attempts; delete from partner_events; delete from partner_operations; delete from refund_history; delete from refund_requests; delete from company_accounts; delete from credit_requests; delete from service_disputes; delete from balance_checks; delete from service_applications; delete from service_reviews; delete from services; delete from professional_regions; delete from professionals; delete from company_members; delete from companies;
delete from fee_rules where company_id is not null or modality_id is not null or vehicle_type_id is not null; delete from minimum_rates;
set local session_replication_role = origin;
update payment_settings set partner_name = 'Parceiro Teste', manual_enabled = true, provider = null; -- registro manual ligado
insert into auth.users (id, email) select ('00000000-0000-0000-0000-00000000000' || i)::uuid, 'u' || i || '@teste.local' from generate_series(1, 8) i;
insert into staff_roles values ('00000000-0000-0000-0000-000000000001', 'admin'), ('00000000-0000-0000-0000-000000000002', 'operations'), ('00000000-0000-0000-0000-000000000003', 'finance');
insert into companies (id, legal_name, cnpj, status) values ('a0000000-0000-0000-0000-000000000000', 'Teste A', '11222333000181', 'approved'), ('b0000000-0000-0000-0000-000000000000', 'Teste B', '12ABC34501DE35', 'approved');
insert into company_members (company_id, user_id) values ('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000004'), ('b0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000005');
insert into professionals (id, user_id, kinds, full_name, cpf, status, cnh_category, cnh_expires_on, phone) values
  ('c0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000006', '{driver,carrier}', 'Motorista E', '52998224725', 'approved', 'AE', current_date + 300, '71999990000'),
  ('d0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000007', '{driver}', 'Motorista B', '11144477735', 'approved', 'B', current_date + 300, '71999990001');
insert into professional_regions select p.id, r.id from professionals p, regions r where r.city = 'Salvador';
create temp table ref as select (select id from regions where city = 'Salvador') reg, (select id from vehicle_types where name = 'Truck') truck;
create temp table svc (n int, id uuid); grant all on ref, svc to authenticated;
create function pg_temp.login(i int) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || i, 'role', 'authenticated', 'aal', 'aal2')::text, true) $$;
create function pg_temp.d(kind text, extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('company_id', 'a0000000-0000-0000-0000-000000000000', 'modality_id', (select id from public.service_modalities m where m.kind::text = d.kind order by m.unit desc, m.id limit 1), 'origin', 'Rua Teste, 1', 'origin_region_id', reg,
    'destination', 'Rua Fim, 2', 'destination_region_id', reg, 'starts_at', now() + interval '2 hours', 'due_at', now() + interval '10 hours', 'vehicle_type_id', truck, 'unit_price_cents', 50000, 'units', 1, 'load_kind', 'partial', 'cargo', 'general', 'toll', 'none', 'insurance_by', 'company', 'insurer', 'Seguradora Teste', 'policy', 'AP-123', 'distance_km', 30, 'stops', 3, 'areas', 'Cabula, Brotas') || extra from ref $$;
create function pg_temp.s(i int) returns uuid language sql as $$ select id from svc where n = i $$;
create function pg_temp.st(i int) returns text language sql as $$ select public.service_view(pg_temp.s(i)) ->> 'status' $$;

-- Regra sem nota nem espera, para o pagamento seguir sozinho depois da confirmação.
update commercial_rules set requires_invoice = false, release_days = 0 where company_id is null;
create function pg_temp.w(k text) returns bigint language sql as $$ select (public.wallet('a0000000-0000-0000-0000-000000000000') ->> k)::bigint $$;
create function pg_temp.stage(i int) returns text language sql as $$ select public.service_money(pg_temp.s(i)) ->> 'stage' $$;
create function pg_temp.op(i int) returns uuid language sql as $$ select (public.service_money(pg_temp.s(i)) #>> '{operation,id}')::uuid $$;
create function pg_temp.pub(i int, cents int default 50000) returns void language plpgsql as $$ begin
  perform pg_temp.login(4); insert into svc select i, public.publish_service(pg_temp.d('driver_trip', jsonb_build_object('unit_price_cents', cents))); end $$;
create function pg_temp.hire(i int) returns void language plpgsql as $$ begin
  perform pg_temp.login(4); perform public.choose_professional(pg_temp.s(i), 'c0000000-0000-0000-0000-000000000000'); end $$;
create function pg_temp.deliver(i int) returns void language plpgsql as $$ begin
  perform pg_temp.login(6); perform public.answer_choice(pg_temp.s(i), true); perform public.start_service(pg_temp.s(i));
  insert into storage.objects (bucket_id, name) values ('documents', 'service/' || pg_temp.s(i) || '/x.pdf');
  perform public.deliver_service(pg_temp.s(i), array['service/' || pg_temp.s(i) || '/x.pdf'], null, 1); end $$;
set local role authenticated;

-- Sem parceiro, conta real não movimenta dinheiro
reset role; update payment_settings set manual_enabled = false; set local role authenticated;
select pg_temp.login(4);
select is(wallet('a0000000-0000-0000-0000-000000000000') ->> 'mode', 'blocked', 'sem parceiro a carteira fica bloqueada');
select ok(not can_publish('a0000000-0000-0000-0000-000000000000'), 'sem parceiro, empresa real não publica');
select throws_ok($$ select publish_service(jsonb_build_object('company_id', 'a0000000-0000-0000-0000-000000000000')) $$, 'P0001', 'not_open', 'o banco também recusa');
select throws_ok($$ select request_credit(100000, current_date + 1) $$, 'P0001', 'partner_missing', 'não pede depósito sem parceiro');
select pg_temp.login(3);
select throws_ok($$ select record_deposit('a0000000-0000-0000-0000-000000000000', 100, current_date, 'x', gen_random_uuid()) $$, 'P0001', 'partner_missing', 'equipe não registra depósito sem parceiro');
select throws_ok($$ select set_test_account('a0000000-0000-0000-0000-000000000000', null, true) $$, '42501', null, 'só administrador marca conta de teste');
select pg_temp.login(1);
select throws_ok($$ select set_payment_settings('', true) $$, 'P0001', 'missing_partner', 'registro manual exige o nome do parceiro');
select throws_ok($$ select set_payment_settings('Banco', true) $$, 'P0001', 'missing_terms', 'registro manual exige os termos publicados');
select lives_ok($$ select set_test_account('a0000000-0000-0000-0000-000000000000', null, true) $$, 'marca a empresa como teste');
select ok(can_publish('a0000000-0000-0000-0000-000000000000'), 'conta de teste publica');
-- Conta de teste não contrata profissional real, nem aparece para ele
select pg_temp.pub(1);
select is(pg_temp.w('reserved'), 0::bigint, 'publicar não reserva');
select is(pg_temp.stage(1), 'awaiting_hire', 'aguardando contratação');
select pg_temp.login(6);
select is(jsonb_array_length(my_offers()), 0, 'motorista real não vê carga de teste');
select pg_temp.login(4);
select throws_ok($$ select pg_temp.hire(1) $$, 'P0001', 'test_mismatch', 'conta de teste não contrata conta real');
select pg_temp.login(1);
select lives_ok($$ select set_test_account(null, 'c0000000-0000-0000-0000-000000000000', true) $$, 'marca o motorista como teste');
-- 14. Saldo insuficiente
select pg_temp.login(4);
select throws_ok($$ select pg_temp.hire(1) $$, 'P0001', 'wallet_low', 'saldo insuficiente impede a contratação');
select is(pg_temp.st(1), 'available', 'e o serviço continua publicado');
-- 1. Depósito
select lives_ok($$ select request_credit(150000, current_date + 1) $$, 'pede depósito de teste');
select is(pg_temp.w('available'), 0::bigint, 'pedido não vira saldo');
select throws_ok($$ select simulate_partner((select id from partner_operations where kind = 'deposit'), 'failed') $$, 'P0001', 'request_changed', 'empresa só simula o pagamento dela');
select pg_temp.login(5);
select throws_ok($$ select wallet('a0000000-0000-0000-0000-000000000000') $$, '42501', null, 'outra empresa não vê a carteira');
select is((select count(*)::int from partner_operations) + (select count(*)::int from refund_requests), 0, 'nem as operações');
select pg_temp.login(4);
select is(simulate_partner((select id from partner_operations where kind = 'deposit'), 'succeeded'), 'processed', 'simulador confirma o depósito');
select is(pg_temp.w('available'), 150000::bigint, 'saldo disponível de R$ 1.500');
select is((select status from credit_requests), 'paid', 'pedido fica pago');
select throws_ok($$ select simulate_partner((select id from partner_operations where kind = 'deposit'), 'succeeded') $$, 'P0001', 'request_changed', 'não simula duas vezes');
-- 2 e 3. Contratação e reserva
select lives_ok($$ select pg_temp.hire(1) $$, 'contrata');
select results_eq($$ select pg_temp.w('available'), pg_temp.w('reserved') $$, $$ values (95000::bigint, 55000::bigint) $$, 'reserva o valor inteiro');
select is(pg_temp.stage(1), 'reserved', 'valor reservado');
select pg_temp.login(6);
select lives_ok($$ select answer_choice(pg_temp.s(1), false) $$, 'motorista recusa');
select pg_temp.login(4);
select results_eq($$ select pg_temp.w('available'), pg_temp.w('reserved') $$, $$ values (150000::bigint, 0::bigint) $$, 'recusa libera a reserva');
-- 7. Cancelamento
select pg_temp.pub(2);

select pg_temp.hire(2);
select lives_ok($$ select cancel_service(pg_temp.s(2), 'Não preciso mais') $$, 'cancela depois de reservar');
select results_eq($$ select pg_temp.w('available'), pg_temp.w('reserved') $$, $$ values (150000::bigint, 0::bigint) $$, 'reserva cancelada volta uma vez só');
select is(pg_temp.stage(2), 'reserve_released', 'reserva liberada');
select lives_ok($$ select cancel_service(pg_temp.s(1), 'Não preciso mais') $$, 'cancela sem reserva');
select is(pg_temp.stage(1), 'cancelled', 'operação cancelada');
-- 4, 5 e 6. Entrega, confirmação e pagamento
select pg_temp.pub(3); select pg_temp.hire(3); select pg_temp.deliver(3);
select is(pg_temp.stage(3), 'proof_sent', 'comprovante enviado');
select pg_temp.login(4);
select lives_ok($$ select confirm_delivery(pg_temp.s(3), 5, '') $$, 'empresa confirma');
select is(pg_temp.stage(3), 'payment_requested', 'pagamento solicitado');
select is(pg_temp.w('paying'), 55000::bigint, 'sai da reserva e fica em pagamento');
select pg_temp.login(3);
select throws_ok($$ select record_payout('c0000000-0000-0000-0000-000000000000', array[pg_temp.s(3)], current_date, 'Pix', gen_random_uuid()) $$, 'P0001', 'test_account', 'repasse manual não vale para conta de teste');
-- Falha, nova tentativa e pagamento
select is((select status from partner_operations where id = pg_temp.op(3)), 'failed', 'sem conta de recebimento o pagamento não sai');
select throws_ok($$ select retry_operation(pg_temp.op(3)) $$, 'P0001', 'missing_account', 'nova tentativa exige a conta');
select pg_temp.login(6);
select lives_ok($$ select save_payment_account('Motorista E', 'self', '52998224725', 'cpf', '52998224725') $$, 'motorista informa a conta');
select pg_temp.login(3);
select lives_ok($$ select retry_operation(pg_temp.op(3)) $$, 'tenta de novo');
select throws_ok($$ select set_balance_block('c0000000-0000-0000-0000-000000000000', 1000, true, 'Análise', gen_random_uuid()) $$, 'P0001', 'insufficient_balance', 'não bloqueia valor já pedido ao parceiro');
select is(simulate_partner(pg_temp.op(3), 'failed'), 'processed', 'parceiro recusa');
select is(pg_temp.st(3), 'awaiting_payment', 'recusa não marca como pago');
select lives_ok($$ select retry_operation(pg_temp.op(3)) $$, 'nova tentativa');
select is(simulate_partner(pg_temp.op(3), 'succeeded'), 'processed', 'parceiro paga');
select is(pg_temp.stage(3), 'payment_done', 'pagamento concluído');
select is((select count(*)::int from partner_attempts where operation_id = pg_temp.op(3)), 5, 'todas as tentativas ficam registradas');
-- 11. Pagamento duplicado e 12. falha de webhook
select is(simulate_partner(pg_temp.op(3), 'succeeded'), 'ignored', 'confirmação repetida é ignorada');
select throws_ok($$ select retry_operation(pg_temp.op(3)) $$, 'P0001', 'request_changed', 'pago não é pedido de novo');
select is((select count(*)::int from ledger_transactions where kind = 'payout'), 1, 'um só pagamento no histórico');
reset role;
select throws_ok($$ insert into partner_operations (kind, environment, provider, status, amount_cents, professional_id, service_id) values ('payout', 'simulation', 'simulador', 'pending', 1, 'c0000000-0000-0000-0000-000000000000', pg_temp.s(3)) $$, '23505', null, 'o banco aceita um pagamento por serviço');
select is(private.apply_event('simulador', 'ev-1', gen_random_uuid(), 'succeeded', 100, 'E1', null), 'review', 'aviso de operação desconhecida vai para revisão');
select is(private.apply_event('simulador', 'ev-1', gen_random_uuid(), 'succeeded', 100, 'E1', null), 'duplicate', 'o mesmo aviso não entra duas vezes');
select throws_ok($$ select receive_partner_event('{}', 'x') $$, 'P0001', 'partner_missing', 'sem chave o webhook fica fechado');
select is(vault.create_secret('chave-de-teste', 'partner_webhook_key') is not null, true, 'chave de teste');
create temp table msg as select json_build_object('provider', 'simulador', 'event_id', 'ev-2', 'operation_id', null, 'outcome', 'succeeded', 'amount_cents', 1, 'sent_at', now())::text b, json_build_object('provider', 'simulador', 'event_id', 'ev-3', 'sent_at', now() - interval '1 hour')::text old;
grant all on msg to anon; set local role anon;
select throws_ok($$ select receive_partner_event(b, 'errada') from msg $$, '42501', null, 'assinatura errada é recusada');
select throws_ok($$ select receive_partner_event(old, encode(extensions.hmac(old, 'chave-de-teste', 'sha256'), 'hex')) from msg $$, '42501', null, 'aviso antigo é recusado');
select is((select receive_partner_event(b, encode(extensions.hmac(b, 'chave-de-teste', 'sha256'), 'hex')) from msg), 'review', 'aviso assinado entra e, sem operação, fica em revisão');
select throws_ok($$ select private.apply_event('simulador', 'ev-9', null, 'succeeded', 1, null, null) $$, '42501', null, 'ninguém aplica aviso por fora');
-- 8 e 9. Reembolso
set local role authenticated; select pg_temp.login(4);
select is(pg_temp.w('available'), 95000::bigint, 'sobra R$ 950');
select throws_ok($$ select request_refund(1000, gen_random_uuid()) $$, 'P0001', 'missing_destination_account', 'reembolso exige conta de destino');
select throws_ok($$ select save_company_account('cnpj', '12ABC34501DE35') $$, 'P0001', 'pix_other_cnpj', 'só aceita o CNPJ da própria empresa');
select lives_ok($$ select save_company_account('cnpj', '11222333000181') $$, 'informa a conta');
select throws_ok($$ select details_encrypted from company_accounts $$, '42501', null, 'dados cifrados não são lidos direto');
select pg_temp.pub(4, 40000); select pg_temp.hire(4);
select throws_ok($$ select request_refund(60000, gen_random_uuid()) $$, 'P0001', 'refund_over_balance', 'valor reservado não é reembolsado');
select lives_ok($$ select request_refund(20000, 'f9000000-0000-0000-0000-000000000000') $$, 'pede reembolso parcial');
select throws_ok($$ select request_refund(20000, 'f9000000-0000-0000-0000-000000000000') $$, '23505', null, 'mesmo pedido não entra duas vezes');
select results_eq($$ select pg_temp.w('available'), pg_temp.w('refunding') $$, $$ values (31000::bigint, 20000::bigint) $$, 'valor pedido sai do disponível');
select throws_ok($$ select review_refund((select id from refund_requests), 'approve') $$, '42501', null, 'empresa não aprova o próprio reembolso');
select pg_temp.login(3);
select throws_ok($$ select review_refund((select id from refund_requests), 'approve') $$, 'P0001', 'account_not_checked', 'aprovar exige conta conferida');
select review_company_account((select id from company_accounts where active), true);
select review_refund((select id from refund_requests), 'review'); select review_refund((select id from refund_requests), 'approve'); select review_refund((select id from refund_requests), 'process');
select throws_ok($$ select review_refund((select id from refund_requests), 'decline', 'Mudou de ideia') $$, 'P0001', 'request_changed', 'em processamento não é recusado');
select is(simulate_partner((select id from partner_operations where kind = 'refund'), 'succeeded'), 'processed', 'parceiro devolve');
select is((select status::text from refund_requests), 'refunded', 'reembolsado');
select is(simulate_partner((select id from partner_operations where kind = 'refund'), 'returned'), 'processed', 'banco de destino devolve o Pix');
select is((select status::text || '/' || (select wallet('a0000000-0000-0000-0000-000000000000') ->> 'refunding') from refund_requests), 'processing/20000', 'volta a processar com o valor separado');
select retry_operation((select id from partner_operations where kind = 'refund'));
select is(simulate_partner((select id from partner_operations where kind = 'refund'), 'succeeded'), 'processed', 'segunda tentativa conclui');
select pg_temp.login(4);
select cancel_service(pg_temp.s(4), 'Não preciso mais');
select lives_ok($$ select request_refund(75000, gen_random_uuid()) $$, 'pede reembolso de todo o saldo');
select is(pg_temp.w('available'), 0::bigint, 'saldo zera, sem ficar negativo');
select lives_ok($$ select cancel_refund(id) from refund_requests where status = 'requested' $$, 'empresa cancela o pedido');
select results_eq($$ select pg_temp.w('available'), pg_temp.w('refunded') $$, $$ values (75000::bigint, 20000::bigint) $$, 'valor volta e o total reembolsado fica');
-- Contestação e prazo
select pg_temp.pub(5, 30000); select pg_temp.hire(5); select pg_temp.deliver(5);
select pg_temp.login(4); select open_dispute(pg_temp.s(5), 'Faltou uma caixa');
reset role; update services set confirm_by = now() - interval '1 hour', confirm_reminded = true where id = pg_temp.s(5);
select is(private.wallet_tick(), 0, 'contestado não confirma sozinho');
set local role authenticated; select pg_temp.login(2);
select is(pg_temp.stage(5), 'contested', 'operação em contestação');
select lives_ok($$ select resolve_dispute(pg_temp.s(5), 'paid', 'Caixa encontrada') $$, 'operação resolve');
select pg_temp.pub(6, 20000); select pg_temp.hire(6); select pg_temp.deliver(6);
reset role; update services set confirm_by = now() - interval '1 hour' where id = pg_temp.s(6);
select is(private.wallet_tick(), 0, 'primeiro avisa a empresa');
select is((select confirm_by > now() + interval '11 hours' from services where id = pg_temp.s(6)), true, 'e dá prazo depois do aviso');
update services set confirm_by = now() where id = pg_temp.s(6);
select is(private.wallet_tick(), 1, 'depois confirma pelo prazo');
-- 14. Conciliação e totais separados
set local role authenticated; select pg_temp.login(3);
select is(simulate_partner(pg_temp.op(6), 'succeeded', 1), 'review', 'valor diferente não é aplicado');
select is((select array_agg(distinct x ->> 'type' order by x ->> 'type') from jsonb_array_elements(list_divergences(true)) x), array['event'], 'e aparece nas divergências');
select is(record_balance_check(true, (wallet_totals(true) ->> 'partner')::bigint - 500, 'Tarifa não prevista'), -500::bigint, 'saldo do parceiro diferente é apontado');
select is((wallet_totals(false) ->> 'deposited')::bigint + (finance_balances('mlog') ->> 'mlog_bank')::bigint, null, 'dinheiro de teste não entra nos totais reais');
select is((wallet_movements('{"simulated":true,"kind":"payout"}') ->> 'count')::int, 1, 'filtro por tipo');
select is((wallet_totals(true) ->> 'partner')::bigint, (select sum((t ->> k)::bigint)::bigint from (select wallet_totals(true) t) x, unnest(array['available', 'reserved', 'refunding', 'owed', 'fees']) k), 'saldo do parceiro = soma do que é de cada um');
select * from finish();
rollback;
