begin;
set local timezone to 'America/Bahia';
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(13);
set local session_replication_role = replica;
truncate companies, professionals, contract_versions, contract_acceptances, contract_settings, onboarding_lessons cascade;
set local session_replication_role = origin;
grant usage on schema extensions to authenticated;
insert into auth.users (id, email, email_confirmed_at) select ('00000000-0000-0000-0000-00000000000' || i)::uuid, 'o' || i || '@teste.local', now() from generate_series(1, 4) i;
create function pg_temp.login(i int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || i, 'role', 'authenticated', 'aal', 'aal2')::text, true) $$;
insert into professionals (id, user_id, kinds, full_name, cpf, status) values
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', '{helper}', 'Ajudante A', '52998224725', 'pending'),
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000003', '{driver}', 'Motorista B', '11144477735', 'suspended');
insert into contract_versions (id, audience, number, title, body, published_at) values ('30000000-0000-0000-0000-000000000001', 'professional', 1, 'Contrato teste', repeat('texto ', 60), now());
set local role authenticated;
select pg_temp.login(4);
select throws_ok($$ select complete_lesson('mlog') $$, '42501', null, 'sem cadastro não registra lição');
select pg_temp.login(2);
select throws_ok($$ insert into onboarding_lessons values ('20000000-0000-0000-0000-000000000002', 'mlog') $$, '42501', null, 'não grava direto na tabela');
select throws_ok($$ select complete_lesson('outra') $$, '23514', null, 'só lições conhecidas');
select lives_ok($$ select complete_lesson(x) from unnest('{mlog,candidatura,dia,seguranca,pagamento}'::text[]) x $$, 'registra lições');
select lives_ok($$ select complete_lesson('mlog') $$, 'repetir não dá erro');
select is((select count(*)::int from onboarding_lessons), 5, 'vê as próprias lições');
select lives_ok($$ select accept_contract('30000000-0000-0000-0000-000000000001') $$, 'aceita o contrato com cadastro em análise');
select pg_temp.login(3);
select is((select count(*)::int from onboarding_lessons), 0, 'não vê lições de outra pessoa');
select throws_ok($$ select accept_contract('30000000-0000-0000-0000-000000000001') $$, 'P0001', 'registration_not_approved', 'suspenso não aceita');
reset role;
select ok(not private.onboarded(p), 'falta uma lição') from professionals p where cpf = '52998224725';
insert into onboarding_lessons values ('20000000-0000-0000-0000-000000000002', 'pontos');
select ok(private.onboarded(p), 'ajudante conclui sem a lição de veículo') from professionals p where cpf = '52998224725';
insert into onboarding_lessons select '20000000-0000-0000-0000-000000000003', x from unnest('{mlog,candidatura,dia,seguranca,pagamento,pontos}'::text[]) x;
select ok(not private.onboarded(p), 'motorista precisa da lição de veículo') from professionals p where cpf = '11144477735';
select pg_temp.login(2);
select throws_ok($$ update professionals set cpf = '39053344705' where id = '20000000-0000-0000-0000-000000000002' $$, 'P0001', 'cpf_signed', 'não troca o CPF depois do aceite');
select * from finish();
rollback;
