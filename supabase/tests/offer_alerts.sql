begin;
set local timezone to 'America/Bahia';
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(29);
select pg_advisory_xact_lock(727001);
set local session_replication_role = replica;
truncate companies, professionals, contact_requests, notifications, private.email_items, private.email_batches, contract_versions cascade;
delete from staff_roles;
set local session_replication_role = origin;
grant usage on schema extensions to authenticated, anon;
insert into auth.users (id, email, email_confirmed_at) select ('00000000-0000-0000-0000-00000000000' || i)::uuid, 'a' || i || '@teste.local', case when i <> 7 then now() end from generate_series(1, 9) i;
insert into staff_roles values ('00000000-0000-0000-0000-000000000001', 'admin'), ('00000000-0000-0000-0000-000000000002', 'operations');
insert into fee_rules (percent_bp, valid_from) select 1000, current_date - 1 where not exists (select 1 from fee_rules);
insert into commercial_rules (company_id) select null where not exists (select 1 from commercial_rules);
create function pg_temp.login(i int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || i, 'role', 'authenticated', 'aal', 'aal2')::text, true) $$;
create function pg_temp.u(i int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-00000000000' || i)::uuid $$;
create function pg_temp.n(i int) returns int language sql security definer as $$ select count(*)::int from public.notifications where user_id = pg_temp.u(i) $$;

set local role authenticated;
select pg_temp.login(2);
select throws_ok($$ select create_test_profile(pg_temp.u(3), 'helper') $$, '42501', null, 'operação não cria perfil de teste');
select pg_temp.login(3);
select throws_ok($$ select create_test_profile(pg_temp.u(3), 'helper') $$, '42501', null, 'nem a própria pessoa');
select throws_ok($$ select private.publish_one('{}') $$, '42501', null, 'publicação interna não é chamada de fora');
select pg_temp.login(1);
select throws_ok($$ select create_test_profile(pg_temp.u(7), 'helper') $$, 'P0001', 'not_confirmed', 'exige e-mail confirmado');
select throws_ok($$ select create_test_profile(pg_temp.u(2), 'helper') $$, 'P0001', 'already_registered', 'equipe não vira perfil de teste');
select throws_ok($$ select create_test_profile(pg_temp.u(3), 'x') $$, 'P0001', 'not_found', 'tipo inválido');
select lives_ok($$ select create_test_profile(pg_temp.u(3), 'company'), create_test_profile(pg_temp.u(4), 'helper'), create_test_profile(pg_temp.u(5), 'driver'), create_test_profile(pg_temp.u(6), 'carrier') $$, 'cria os quatro tipos');
select throws_ok($$ select create_test_profile(pg_temp.u(4), 'driver') $$, 'P0001', 'already_registered', 'um perfil por conta');
reset role;
select ok((select bool_and(is_test and status = 'approved' and not private.valid_cpf(cpf)) from professionals), 'teste, aprovados e com CPF que não existe');
set local role authenticated; select pg_temp.login(1);
select is((select count(*)::int from vehicles), (select count(*)::int from vehicle_types where active), 'um veículo de cada tipo');
select throws_ok($$ select set_test_account(null, id, false) from professionals limit 1 $$, 'P0001', 'account_test_only', 'perfil de teste não vira conta real');
reset role;
-- Um ajudante real, na mesma cidade
insert into professionals (id, user_id, kinds, full_name, cpf, status) values ('20000000-0000-0000-0000-000000000008', pg_temp.u(8), '{helper}', 'Real', '52998224725', 'approved');
insert into professional_regions values ('20000000-0000-0000-0000-000000000008', 1);
delete from notifications; delete from private.email_items;

create function pg_temp.d(k text, o jsonb default '{}') returns jsonb language sql security definer as $$
  select jsonb_build_object('company_id', (select id from public.companies limit 1), 'modality_id', (select id from public.service_modalities where kind::text = k and active order by id limit 1), 'origin', 'Rua do Teste', 'origin_region_id', 1,
    'starts_at', now() + interval '1 day', 'due_at', now() + interval '1 day 8 hours', 'unit_price_cents', 100000, 'units', 1) || o $$;
set local role authenticated;
select pg_temp.login(3);
select lives_ok($$ select publish_service(pg_temp.d('helper_daily')) $$, 'empresa de teste publica');
select is(array[pg_temp.n(4), pg_temp.n(5), pg_temp.n(6), pg_temp.n(8)], array[1, 0, 0, 0], 'só o ajudante de teste é avisado na hora');
select pg_temp.login(4);
select is((select title from notifications), 'Nova oferta para você', 'título do aviso');
select matches((select body from notifications), 'R\$ 1000,00', 'aviso mostra o valor');
select is(jsonb_array_length(my_offers()), 1, 'e a oferta está na lista dele');
reset role;
select is((select path || priority from private.email_items), '/conta/ofertas3', 'e-mail entra na fila, depois dos avisos de serviço');
set local role authenticated; select pg_temp.login(3);
select publish_service(pg_temp.d('helper_daily'));
reset role;
select is((select count(*)::int || title from private.email_items group by title), '1Ofertas novas para você', 'duas ofertas em um e-mail só');
select is(private.queue_offer_digest(), 0, 'resumo da manhã não repete quem já foi avisado');
delete from notifications; delete from private.email_items;

-- Várias cargas de uma vez
set local role authenticated; select pg_temp.login(3);
select is(cardinality(publish_loads(pg_temp.d('freight', jsonb_build_object('load_kind', 'partial', 'cargo', 'general', 'toll', 'none', 'insurance_by', 'company', 'insurer', 'Seguradora Teste', 'policy', 'AP-123', 'vehicle_type_id', (select min(id) from vehicle_types where active), 'destination_region_id', 1)),
  (select jsonb_agg(jsonb_build_object('distance_km', 30, 'stops', i, 'areas', 'Brotas', 'unit_price_cents', 100000)) from generate_series(1, 7) i))), 7, 'publica 7 cargas');
select is(pg_temp.n(6), 1, 'motorista com veículo recebe um aviso só');
select pg_temp.login(6);
select is((select title from notifications), '7 ofertas novas para você', 'com a quantidade');
select matches((select body from notifications), 'Veja todas', 'e lista até cinco');
select is(pg_temp.n(4), 0, 'ajudante não recebe carga');
reset role;
-- Aprovado depois da publicação entra no resumo da manhã
delete from private.offer_notices where professional_id in (select id from professionals where 'helper' = any (kinds) and is_test);
select is(private.queue_offer_digest(), 1, 'quem não foi avisado entra no resumo');
select is(private.queue_offer_digest(), 0, 'uma vez só');

-- Conta real que virou teste volta para análise
set local role authenticated; select pg_temp.login(1);
select lives_ok($$ select set_test_account(null, '20000000-0000-0000-0000-000000000008', true) $$, 'conta real vira teste');
select lives_ok($$ select set_test_account(null, '20000000-0000-0000-0000-000000000008', false) $$, 'e volta');
select is((select status::text from professionals where id = '20000000-0000-0000-0000-000000000008'), 'pending', 'mas passa de novo pela análise');
select * from finish();
rollback;
