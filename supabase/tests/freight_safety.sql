begin;
set local timezone to 'America/Bahia';
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
grant usage on schema extensions to authenticated, anon;
set local session_replication_role = replica;
truncate companies, professionals, services, vehicles, contract_versions, minimum_rates, antt_rates cascade;
update payment_settings set partner_name = 'Parceiro Teste', manual_enabled = true;
delete from fee_rules where company_id is not null or modality_id is not null or vehicle_type_id is not null;
insert into fee_rules (percent_bp, valid_from) select 1000, current_date - 1 where not exists (select 1 from fee_rules);
insert into commercial_rules (company_id) select null where not exists (select 1 from commercial_rules);
set local session_replication_role = origin;
insert into auth.users (id, email, email_confirmed_at) select ('00000000-0000-0000-0000-00000000000' || i)::uuid, 'fs' || i || '@teste.local', now() from generate_series(1, 5) i;
insert into staff_roles values ('00000000-0000-0000-0000-000000000001', 'finance'), ('00000000-0000-0000-0000-000000000001', 'admin');
create function pg_temp.login(i int) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || i, 'role', 'authenticated', 'aal', 'aal2')::text, true) $$;
insert into companies (id, legal_name, cnpj, status) values ('a0000000-0000-0000-0000-000000000000', 'Teste A', '11222333000181', 'approved'), ('b0000000-0000-0000-0000-000000000000', 'Teste B', '11444777000161', 'approved');
insert into company_members (company_id, user_id) values ('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000002'), ('b0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000005');
insert into professionals (id, user_id, kinds, full_name, cpf, status, cnh_category, cnh_expires_on, phone, rntrc) values
  ('c0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000003', '{carrier,helper}', 'Mateus Silva', '52998224725', 'approved', 'B', current_date + 300, '71999990000', '123'),
  ('d0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000004', '{carrier}', 'Outro Motorista', '11144477735', 'approved', 'B', current_date + 300, '71999990001', '456');
insert into professional_regions select p.id, r.id from professionals p, regions r where r.city = 'Salvador';
insert into vehicles (id, vehicle_type_id, plate, capacity_kg, body, owner_professional_id) select ('e0000000-0000-0000-0000-00000000000' || n)::uuid, (select id from vehicle_types where name = 'Bongo ou HR'), 'ABC1D2' || n, 1500, 'Baú', p from (values (1, 'c0000000-0000-0000-0000-000000000000'::uuid), (2, 'd0000000-0000-0000-0000-000000000000')) v(n, p);
insert into vehicle_documents (vehicle_id, kind, storage_path, status) select id, 'CRLV', 'teste/' || id, 'approved' from vehicles;
create temp table ref as select (select id from regions where city = 'Salvador') reg, (select id from vehicle_types where name = 'Bongo ou HR') bongo; grant all on ref to authenticated;
create temp table ids (n int, id uuid); grant all on ids to authenticated;
create function pg_temp.i(k int) returns uuid language sql as $$ select id from ids where n = k $$;
create function pg_temp.d(extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('company_id', 'a0000000-0000-0000-0000-000000000000', 'modality_id', (select id from public.service_modalities where name = 'Veículo com motorista por carga'), 'origin', 'Rua Teste, 1', 'origin_region_id', reg,
    'destination_region_id', reg, 'starts_at', now() + interval '2 hours', 'due_at', now() + interval '10 hours', 'vehicle_type_id', bongo, 'unit_price_cents', 30000, 'units', 1, 'distance_km', 100, 'stops', 2, 'areas', 'Cabula',
    'load_kind', 'full', 'cargo', 'general', 'toll', 'none', 'insurance_by', 'driver') || extra from ref $$;
set local role authenticated;
select pg_temp.login(1); select record_deposit('a0000000-0000-0000-0000-000000000000', 60000, current_date, 'teste', gen_random_uuid());

-- Piso mínimo. Números inventados para o teste: 1 real por km mais 100 reais.
select pg_temp.login(2);
select throws_ok($$ select publish_service(pg_temp.d()) $$, 'P0001', 'floor_unknown', 'sem tabela, lotação não é publicada');
select lives_ok($$ select publish_service(pg_temp.d('{"load_kind":"partial"}')) $$, 'fracionada não depende da tabela');
select throws_ok($$ select save_antt_rates('general', current_date, 'Portaria de teste', '[{"axles":2,"ccd":1,"cc_cents":10000}]') $$, '42501', null, 'só o administrador cadastra');
select pg_temp.login(1);
select throws_ok($$ select save_antt_rates('general', current_date, 'Portaria de teste', '[{"axles":8,"ccd":1,"cc_cents":10000}]') $$, 'P0001', 'invalid_rates', 'eixo fora da lista');
select lives_ok($$ select save_antt_rates('general', current_date, 'Portaria de teste', '[{"axles":2,"ccd":1,"cc_cents":10000}]') $$, 'cadastra a tabela');
select save_antt_rates('general', current_date + 5, 'Portaria futura', '[{"axles":2,"ccd":9,"cc_cents":10000}]');
select pg_temp.login(2);
select is((select check_floors(bongo, '[{"load_kind":"full","cargo":"general","distance_km":100}]') -> 0 ->> 'cents' from ref), '20000', 'usa a tabela em vigor, não a futura');
select throws_ok($$ select publish_service(pg_temp.d('{"unit_price_cents":19999}')) $$, 'P0001', 'below_floor', 'abaixo do piso não publica');
select throws_ok($$ select publish_loads(pg_temp.d(), '[{"unit_price_cents":20000},{"unit_price_cents":100}]') $$, 'P0001', 'below_floor', 'uma carga abaixo derruba todas');
select throws_ok($$ select publish_service(pg_temp.d('{"cargo":"chilled"}')) $$, 'P0001', 'floor_unknown', 'cada tipo de carga tem a sua tabela');
select throws_ok($$ select publish_service(pg_temp.d('{"load_kind":""}')) $$, 'P0001', 'missing_cargo', 'exige lotação ou fracionada');
select throws_ok($$ select publish_service(pg_temp.d('{"load_kind":"partial","dedicated":true}')) $$, 'P0001', 'dedicated_is_full', 'dedicada é lotação');
select throws_ok($$ select publish_service(pg_temp.d('{"toll":"company"}')) $$, 'P0001', 'invalid_toll', 'pedágio exige o valor');
select throws_ok($$ select publish_service(pg_temp.d('{"insurance_by":"company"}')) $$, 'P0001', 'invalid_insurance', 'seguro da empresa exige a apólice');
select lives_ok($$ insert into ids select 1, publish_service(pg_temp.d('{"toll":"company","toll_cents":1500,"unit_price_cents":20000}')) $$, 'no piso, publica');
select is((select array[x ->> 'floor_cents', x ->> 'toll_cents', x ->> 'load_kind'] from service_view(pg_temp.i(1)) x), array['20000', '1500', 'full'], 'guarda o piso e o pedágio');
select throws_ok($$ select publish_service(pg_temp.d(jsonb_build_object('modality_id', (select id from service_modalities where name = 'Veículo com motorista por entrega'), 'unit_price_cents', 9999))) $$, 'P0001', 'below_floor', 'por entrega, soma as paradas');
select throws_ok($$ select set_floor_axles((select bongo from ref), 0) $$, '42501', null, 'empresa não muda os eixos');
select is((select count(*)::int from antt_rates), 0, 'empresa não lê a tabela interna');

-- Proposta de valor
select pg_temp.login(3);
select throws_ok($$ select propose_price(pg_temp.i(1), 20000, 'Trecho ruim') $$, 'P0001', 'proposal_low', 'proposta precisa ser maior');
select throws_ok($$ select propose_price(pg_temp.i(1), 30000, '') $$, 'P0001', 'proposal_reason', 'proposta exige motivo');
select lives_ok($$ select propose_price(pg_temp.i(1), 30000, 'Trecho ruim') $$, 'agregado propõe');
select throws_ok($$ select propose_price(pg_temp.i(1), 35000, 'Trecho ruim') $$, 'P0001', 'proposal_once', 'uma proposta por carga');
select is((select x -> 'proposal' ->> 'status' from jsonb_array_elements(my_offers()) x where x ->> 'id' = pg_temp.i(1)::text), 'pending', 'vê a própria proposta');
select throws_ok($$ select service_offers(pg_temp.i(1)) $$, '42501', null, 'motorista não vê as propostas dos outros');
select pg_temp.login(4); select propose_price(pg_temp.i(1), 90000, 'Muito longe');
select pg_temp.login(5);
select throws_ok($$ select service_offers(pg_temp.i(1)) $$, '42501', null, 'outra empresa não vê');
reset role; insert into ids select 100 + row_number() over (order by unit_price_cents), id from service_proposals; set local role authenticated;
select throws_ok($$ select answer_proposal(pg_temp.i(101), true) $$, '42501', null, 'outra empresa não responde');
select pg_temp.login(2);
select is((select service_offers(pg_temp.i(1)) -> 0 -> 'quote' ->> 'total_cents'), '33000', 'empresa vê o total com a taxa');
select is(jsonb_array_length(company_home() -> 'proposals'), 1, 'proposta aparece no início da empresa');
select throws_ok($$ select answer_proposal(pg_temp.i(102), true) $$, 'P0001', 'wallet_low', 'sem saldo não aceita');
select is((service_view(pg_temp.i(1)) ->> 'unit_price_cents'), '20000', 'e o preço não muda');
select lives_ok($$ select answer_proposal(pg_temp.i(102), false) $$, 'recusa uma');
select lives_ok($$ select answer_proposal(pg_temp.i(101), true) $$, 'aceita a outra');
select is((select array[x ->> 'status', x ->> 'total_cents', x ->> 'offer_price_cents'] from service_view(pg_temp.i(1)) x), array['professional_selected', '33000', '20000'], 'preço novo e profissional escolhido');
reset role;
select is((select sum(e.amount_cents)::bigint from ledger_transactions t join ledger_entries e on e.transaction_id = t.id where t.service_id = pg_temp.i(1) and t.kind = 'reserve' and e.direction = 'debit'), 33000::bigint, 'reserva o total novo');
select throws_ok($$ update service_financials set fee_cents = 1 where service_id = pg_temp.i(1) $$, 'P0001', null, 'preço não muda por fora');
set local role authenticated;
select pg_temp.login(3);
select lives_ok($$ select answer_choice(pg_temp.i(1), false) $$, 'quem propôs desiste');
select pg_temp.login(2);
select is((select array[x ->> 'unit_price_cents', x ->> 'total_cents', x ->> 'offer_price_cents'] from service_view(pg_temp.i(1)) x), array['20000', '22000', null], 'a carga volta ao valor publicado');
reset role;
select ok(not private.is_reserved(pg_temp.i(1)), 'e a reserva é devolvida');
select is((select count(*)::int from audit_log where table_name = 'service_financials' and new_data ->> 'service_id' = pg_temp.i(1)::text), 2, 'as duas mudanças ficam na auditoria');

-- Pedágio e seguro antes do início
set local role authenticated;
select pg_temp.login(2);
insert into ids select 2, publish_service(pg_temp.d('{"toll":"company","toll_cents":1500}'));
select choose_professional(pg_temp.i(2), 'c0000000-0000-0000-0000-000000000000');
select pg_temp.login(3);
select answer_choice(pg_temp.i(2), true, 'e0000000-0000-0000-0000-000000000001');
reset role; insert into service_compliance (service_id, ciot) values (pg_temp.i(2), '123456789012') on conflict (service_id) do update set ciot = excluded.ciot; set local role authenticated;
select throws_ok($$ select start_service(pg_temp.i(2)) $$, 'P0001', 'missing_toll', 'sem vale não inicia');
select throws_ok($$ select set_load_docs(pg_temp.i(2), '{"toll_voucher":"V-1"}') $$, '42501', null, 'motorista não registra o vale');
select pg_temp.login(2);
select throws_ok($$ select set_load_docs(pg_temp.i(2), '{"insurer":"Seg","policy":"123"}') $$, '42501', null, 'empresa não informa o seguro do motorista');
select lives_ok($$ select set_load_docs(pg_temp.i(2), '{"toll_voucher":"V-1"}') $$, 'empresa registra o vale');
select pg_temp.login(3);
select throws_ok($$ select start_service(pg_temp.i(2)) $$, 'P0001', 'missing_insurance', 'sem seguro não inicia');
select throws_ok($$ select set_load_docs(pg_temp.i(2), '{"policy":"123"}') $$, 'P0001', 'invalid_insurance', 'apólice exige seguradora');
select lives_ok($$ select set_load_docs(pg_temp.i(2), '{"insurer":"Seg","policy":"123"}') $$, 'motorista informa o seguro');
select is((select ciot from service_compliance where service_id = pg_temp.i(2)), '123456789012', 'o CIOT continua');
select lives_ok($$ select start_service(pg_temp.i(2)) $$, 'com tudo registrado, inicia');

-- Favoritos
select pg_temp.login(5);
select throws_ok($$ select set_favorite('c0000000-0000-0000-0000-000000000000', true) $$, '42501', null, 'só favorita quem já conhece');
select pg_temp.login(2);
select lives_ok($$ select set_favorite('c0000000-0000-0000-0000-000000000000', true) $$, 'salva nos favoritos');
select is(my_favorites() -> 0 ->> 'name', 'Mateus Silva', 'aparece na lista');
select pg_temp.login(5); select is(my_favorites(), '[]'::jsonb, 'outra empresa não vê');
select pg_temp.login(2); select set_favorite('c0000000-0000-0000-0000-000000000000', false); select is(my_favorites(), '[]'::jsonb, 'sai da lista');
select throws_ok($$ select * from company_favorites $$, '42501', null, 'tabela fechada');

-- Repetição
select throws_ok($$ select repeat_alerts() $$, '42501', null, 'empresa não vê o alerta geral');
reset role;
set local session_replication_role = replica;
insert into services (company_id, modality_id, origin, origin_region_id, starts_at, due_at, unit_price_cents, units, status, professional_id) select 'a0000000-0000-0000-0000-000000000000', (select id from service_modalities where kind = 'helper_daily' limit 1), 'Local', reg, now() - interval '9 days', now() - interval '1 day', 100, 9, 'paid', 'c0000000-0000-0000-0000-000000000000' from ref;
set local session_replication_role = origin;
set local role authenticated;
select pg_temp.login(1);
select is(repeat_alerts() -> 0 ->> 'days', '10', 'soma diárias e cargas dos últimos 30 dias');

-- Contratos separados
select save_contract_draft('Contrato do ajudante', repeat('texto ', 50), 'professional'); select publish_contract('professional');
select save_contract_draft('Contrato do agregado', repeat('texto ', 50), 'carrier');
reset role; delete from notifications; set local role authenticated;
select is(publish_contract('carrier'), 1, 'publica o contrato do agregado');
reset role;
select is((select count(*)::int from notifications where title like 'Contrato%'), 2, 'avisa quem tem veículo');
select is(private.contracts_of('{driver}'), '{professional}', 'motorista só aceita o dele');
set local role authenticated;
select pg_temp.login(3);
select lives_ok($$ select accept_contract((select id from contract_versions where audience = 'professional')) $$, 'aceita o de ajudante');
select throws_ok($$ select answer_offer(pg_temp.i(1), true) $$, 'P0001', null, 'e ainda não se candidata à carga');
select pg_temp.login(4);
select throws_ok($$ select accept_contract((select id from contract_versions where audience = 'professional')) $$, 'P0001', 'contract_changed', 'agregado não aceita o contrato errado');
select throws_ok($$ select answer_offer(pg_temp.i(1), true) $$, 'P0001', 'contract_pending', 'sem o contrato do agregado, não se candidata');
select lives_ok($$ select accept_contract((select id from contract_versions where audience = 'carrier')) $$, 'aceita o do agregado');
select lives_ok($$ select answer_offer(pg_temp.i(1), true) $$, 'e se candidata');

-- Senha pelo CPF
reset role;
delete from vault.secrets where name in ('auth_url', 'auth_public_key'); delete from private.cpf_recoveries; delete from net.http_request_queue;
set local role anon;
select throws_ok($$ select cpf_recover('52998224725') $$, 'P0001', 'recover_unavailable', 'sem configuração, avisa');
reset role;
select vault.create_secret('http://auth.teste', 'auth_url'), vault.create_secret('chave', 'auth_public_key');
set local role anon;
select throws_ok($$ select cpf_recover('123') $$, 'P0001', 'invalid_cpf', 'confere o formato');
select lives_ok($$ select cpf_recover('52998224725') $$, 'CPF cadastrado');
select lives_ok($$ select cpf_recover('00000000191') $$, 'CPF desconhecido tem a mesma resposta');
select cpf_recover('52998224725'); select cpf_recover('52998224725');
select throws_ok($$ select cpf_recover('52998224725') $$, 'P0001', 'too_many_attempts', 'limita os pedidos');
reset role;
select is((select count(*)::int from net.http_request_queue where url = 'http://auth.teste/recover' and convert_from(body, 'UTF8') like '%fs3@teste.local%'), 3, 'só pede e-mail para conta existente');
select * from finish();
rollback;
