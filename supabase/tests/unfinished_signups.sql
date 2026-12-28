begin;
set local timezone to 'America/Bahia';
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(6);
grant usage on schema extensions to authenticated;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000001', 'n1@teste.local', now(), '{}'), ('00000000-0000-0000-0000-000000000002', 'n2@teste.local', null, '{"full_name":"Parou no e-mail","perfil":"profissional"}'),
  ('00000000-0000-0000-0000-000000000003', 'n3@teste.local', now(), '{"full_name":"Parou no cadastro","perfil":"empresa"}'), ('00000000-0000-0000-0000-000000000004', 'n4@teste.local', now(), '{}'), ('00000000-0000-0000-0000-000000000005', 'n5@teste.local', now(), '{}');
insert into staff_roles values ('00000000-0000-0000-0000-000000000001', 'operations'), ('00000000-0000-0000-0000-000000000005', 'finance');
insert into professionals (user_id, kinds, full_name, cpf) values ('00000000-0000-0000-0000-000000000004', '{helper}', 'Completo', '52998224725');
create function pg_temp.login(i int) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || i, 'role', 'authenticated', 'aal', 'aal2')::text, true) $$;
set local role authenticated;
select pg_temp.login(1);
select results_eq($$ select name, kind, confirmed from unfinished_signups() where email = 'n2@teste.local' $$, $$ values ('Parou no e-mail', 'professional', false) $$, 'mostra quem não confirmou o e-mail');
select results_eq($$ select kind, confirmed from unfinished_signups() where email = 'n3@teste.local' $$, $$ values ('company', true) $$, 'mostra quem não preencheu os dados');
select is((select count(*)::int from unfinished_signups() where email in ('n1@teste.local', 'n4@teste.local', 'n5@teste.local')), 0, 'sem equipe nem cadastro completo');
select pg_temp.login(5);
select throws_ok('select * from unfinished_signups()', '42501', null, 'financeiro não vê');
select pg_temp.login(3);
select throws_ok('select * from unfinished_signups()', '42501', null, 'usuário comum não vê');
set local role anon;
select throws_ok('select * from public.unfinished_signups()', '42501', null, 'visitante não vê');
select * from finish();
rollback;
