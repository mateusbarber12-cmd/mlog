-- Carga montada para várias cidades.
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

select pg_temp.login(2);
create function pg_temp.c(variadic names text[]) returns jsonb language sql as $$ select jsonb_build_object('load_kind', 'partial', 'stops', 5, 'areas', '', 'delivery_cities', (select jsonb_agg(jsonb_build_object('region_id', r.id, 'areas', case when i = 1 then 'Centro, Tomba' end) order by i) from unnest(names) with ordinality n(c, i) join public.regions r on r.city = c)) $$;
select lives_ok($$ insert into ids select 1, publish_service(pg_temp.d(pg_temp.c('Feira de Santana', 'Serrinha', 'Ilhéus'))) $$, 'publica com três cidades');
select is((select areas from services where id = pg_temp.i(1)), 'Feira de Santana: Centro, Tomba; Serrinha; Ilhéus', 'texto das entregas');
select is(service_view(pg_temp.i(1)) ->> 'destination_city', 'Feira de Santana e mais 2 cidades', 'nome no cartão');
select is(jsonb_array_length(service_view(pg_temp.i(1)) -> 'cities'), 3, 'cidades no detalhe');
select is((select jsonb_array_length(list_services(p_region => (select id from regions where city = 'Ilhéus')))), 1, 'filtro acha pela última cidade');
select lives_ok($$ insert into ids select 2, publish_service(pg_temp.d(pg_temp.c('Salvador', 'Camaçari'))) $$, 'duas cidades');
select is(service_view(pg_temp.i(2)) ->> 'destination_city', 'Salvador e Camaçari', 'nome com duas');
select throws_ok($$ select publish_service(pg_temp.d(pg_temp.c('Salvador', 'Camaçari') || '{"stops":1}')) $$, 'P0001', 'few_stops', 'mais cidades que paradas');
select throws_ok($$ select publish_service(pg_temp.d(pg_temp.c('Salvador', 'Salvador'))) $$, 'P0001', 'invalid_cities', 'cidade repetida');
select throws_ok($$ select publish_service(pg_temp.d('{"load_kind":"partial","delivery_cities":[{"region_id":-1},{"region_id":-2}]}')) $$, 'P0001', 'invalid_cities', 'cidade que não existe');
select lives_ok($$ insert into ids select 3, publish_service(pg_temp.d('{"load_kind":"partial"}')) $$, 'uma cidade segue igual');
select is((select delivery_cities from services where id = pg_temp.i(3)), null, 'sem lista');
reset role; set local session_replication_role = replica;
update services set professional_id = 'c0000000-0000-0000-0000-000000000000', vehicle_id = 'e0000000-0000-0000-0000-000000000001' where id = pg_temp.i(1);
select ok(private.service_contract_text(s) like '%Feira de Santana/BA, Serrinha/BA, Ilhéus/BA%', 'contrato cita todas') from services s where id = pg_temp.i(1);
select * from finish();
rollback;
