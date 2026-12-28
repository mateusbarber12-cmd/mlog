-- Aviso de cancelamento para candidatos.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(6);
create function pg_temp.login(k text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', k || '000000-0000-0000-0000-000000000000', 'role', 'authenticated', 'aal', 'aal2')::text, true) $$;
insert into auth.users (id, email) select (k || '000000-0000-0000-0000-000000000000')::uuid, k || '@cancela.local' from unnest(array['b1','c1','c2']) k;
insert into companies (id, legal_name, cnpj, status) values ('b1000000-0000-0000-0000-000000000000', 'Uma', '11222333000181', 'approved');
insert into company_members (company_id, user_id) values ('b1000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000000');
insert into professionals (id, user_id, kinds, full_name, cpf, status) values ('c1000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', '{helper}', 'A', '52998224725', 'approved'), ('c2000000-0000-0000-0000-000000000000', 'c2000000-0000-0000-0000-000000000000', '{helper}', 'B', '11144477735', 'approved');
set local session_replication_role = replica;
insert into services (id, company_id, modality_id, origin, origin_region_id, starts_at, due_at, unit_price_cents, units, notes, status)
  select x.id::uuid, 'b1000000-0000-0000-0000-000000000000', (select min(id) from service_modalities where kind = 'helper_daily'), 'Rua', (select min(id) from regions), x.t, x.t + interval '1 day', 10000, 1, 'x', 'negotiating'
  from (values ('d1000000-0000-0000-0000-000000000000', now() + interval '2 days'), ('d2000000-0000-0000-0000-000000000000', now() - interval '2 hours')) x(id, t);
insert into service_applications (service_id, professional_id, status) values
  ('d1000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'applied'), ('d1000000-0000-0000-0000-000000000000', 'c2000000-0000-0000-0000-000000000000', 'withdrawn'), ('d2000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'applied');
set local session_replication_role = origin;
set local role authenticated; select pg_temp.login('b1');
select lives_ok($$ select cancel_service('d1000000-0000-0000-0000-000000000000', 'Motivo interno da empresa') $$, 'empresa cancela');
select lives_ok($$ select cancel_service('d2000000-0000-0000-0000-000000000000', 'Horário passou') $$, 'cancela serviço vencido');
reset role;
select is((select count(*) from notifications where user_id = 'c1000000-0000-0000-0000-000000000000' and service_id is null and title like '%cancelado' and private.notice_path(title, service_id) = '/conta/avisos'), 1::bigint, 'candidato recebe um aviso');
select ok((select body not like '%Motivo interno%' and body like '%Não precisa ir%' from notifications where user_id = 'c1000000-0000-0000-0000-000000000000'  ), 'sem o motivo da empresa');
select is((select count(*) from notifications where user_id = 'c2000000-0000-0000-0000-000000000000'), 0::bigint, 'quem retirou a candidatura não recebe');
select is((select count(*) from notifications where user_id = 'c1000000-0000-0000-0000-000000000000'), 1::bigint, 'horário vencido não gera aviso');
select * from finish();
rollback;
