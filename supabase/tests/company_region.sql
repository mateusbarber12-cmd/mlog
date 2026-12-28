-- Profissionais na cidade da empresa: só números, só aprovados, e contas reais e de teste separadas.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);
create function pg_temp.login(k text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', k || '000000-0000-0000-0000-000000000000', 'role', 'authenticated', 'aal', 'aal2')::text, true) $$;
insert into auth.users (id, email) select (k || '000000-0000-0000-0000-000000000000')::uuid, k || '@regiao.local' from unnest(array['b1','b2','b3']) k;
insert into regions (city, state, active) values ('São Tomé do Teste', 'BA', true);
insert into companies (id, legal_name, cnpj, status, city, state) values ('b1000000-0000-0000-0000-000000000000', 'Uma', '11222333000181', 'approved', ' sao tome do teste ', 'BA'), ('b2000000-0000-0000-0000-000000000000', 'Outra', '11444777000161', 'approved', null, null);
insert into company_members (company_id, user_id) values ('b1000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000000'), ('b2000000-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000000');
insert into professionals (id, kinds, full_name, cpf, status, is_test) values
  ('c1000000-0000-0000-0000-000000000000', '{driver,helper}', 'A', '52998224725', 'approved', false), ('c2000000-0000-0000-0000-000000000000', '{driver}', 'B', '11144477735', 'pending', false), ('c3000000-0000-0000-0000-000000000000', '{driver}', 'C', '12345678909', 'approved', true);
insert into professional_regions select p.id, r.id from professionals p, regions r where p.id::text like 'c_000000-%' and r.city = 'São Tomé do Teste';
set local role authenticated;
select pg_temp.login('b1');
select is(company_region() ->> 'driver', '1', 'conta só aprovado e real');
select is(company_region() ->> 'helper', '1', 'quem faz as duas funções conta nas duas');
select is(company_region() ->> 'carrier', '0', 'sem veículo');
select is(company_region() ->> 'served', 'true', 'cidade reconhecida sem acento');
select pg_temp.login('b2');
select is(company_region(), '{"city":null,"served":false,"driver":0,"helper":0,"carrier":0}'::jsonb, 'sem endereço não conta ninguém');
select pg_temp.login('b3');
select throws_ok($$ select company_region() $$, '42501', null, 'só empresa consulta');
set local role anon;
select throws_ok($$ select company_region() $$, '42501', null, 'visitante não consulta');
select * from finish();
rollback;
