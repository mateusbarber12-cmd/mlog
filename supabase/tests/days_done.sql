begin;
set local timezone to 'America/Bahia';
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(7);
set local session_replication_role = replica;
truncate companies, professionals, services cascade;
grant usage on schema extensions to authenticated;
insert into auth.users (id, email, email_confirmed_at) select ('00000000-0000-0000-0000-00000000000' || i)::uuid, 'd' || i || '@teste.local', now() from generate_series(1, 2) i;
insert into profiles (id, full_name) select ('00000000-0000-0000-0000-00000000000' || i)::uuid, 'Pessoa' from generate_series(1, 2) i on conflict do nothing;
insert into professionals (id, user_id, kinds, full_name, cpf, status) values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', '{driver}', 'Motorista', '52998224725', 'approved'), ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', '{driver}', 'Outro', '11144477735', 'approved');
insert into companies (id, legal_name, cnpj, status) values ('10000000-0000-0000-0000-000000000001', 'Empresa', '11444777000161', 'approved');
insert into services (company_id, professional_id, modality_id, origin, origin_region_id, starts_at, due_at, unit_price_cents, units, status)
  select '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', (select id from service_modalities where unit::text = x.unit and worker_kind = 'driver' limit 1), 'Rua', (select min(id) from regions), now(), now(), 10000, x.n, x.st::service_status
  from (values ('per_day', 5, 'paid'), ('per_day', 2, 'awaiting_payment'), ('per_day', 9, 'delivered'), ('per_day', 9, 'cancelled'), ('per_service', 1, 'paid')) x (unit, n, st);
set local session_replication_role = origin;
create function pg_temp.login(i int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || i, 'role', 'authenticated', 'aal', 'aal2')::text, true) $$;
set local role authenticated;
select pg_temp.login(1);
select is((my_reviews() ->> 'days')::int, 7, 'soma as diárias só de serviços confirmados');
select is((my_reviews() ->> 'trips')::int, 1, 'viagem conta à parte');
select is((my_reviews() ->> 'done')::int, 3, 'total de serviços');
select throws_ok($$ select private.days_done('20000000-0000-0000-0000-000000000001') $$, '42501', null, 'cálculo interno não é chamado de fora');
select pg_temp.login(2);
select is((my_reviews() ->> 'days')::int, 0, 'quem não trabalhou tem zero');
select throws_ok($$ select professional_score('20000000-0000-0000-0000-000000000001') $$, '42501', null, 'não vê o total de outra pessoa');
reset role;
select hasnt_function('public', 'preview_offers', 'prévia removida');
select * from finish();
rollback;
