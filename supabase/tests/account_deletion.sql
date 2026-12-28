begin;
set local timezone to 'America/Bahia';
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(22);
set local session_replication_role = replica;
truncate companies, professionals, audit_log cascade;
set local session_replication_role = origin;
update payment_settings set partner_name = 'Parceiro Teste', manual_enabled = true, provider = null; -- registro manual ligado
grant usage on schema extensions to authenticated;
insert into auth.users (id, email, email_confirmed_at) select ('00000000-0000-0000-0000-00000000000' || i)::uuid, 'u' || i || '@teste.local', now() from generate_series(1, 6) i;
insert into staff_roles values ('00000000-0000-0000-0000-000000000001', 'admin');
create function pg_temp.login(i int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || i, 'role', 'authenticated', 'aal', 'aal2')::text, true) $$;
insert into companies (id, legal_name, cnpj, status, phone) values ('10000000-0000-0000-0000-000000000001', 'Empresa T', '11222333000181', 'approved', '7133330000');
insert into company_members (company_id, user_id) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002'), ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003');
insert into professionals (id, user_id, kinds, full_name, cpf, status, phone) values
  ('20000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000004', '{helper}', 'Sem Historico', '52998224725', 'approved', '71999990000'),
  ('20000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000005', '{driver}', 'Com Historico', '11144477735', 'approved', '71999991111');
insert into contact_requests (kind, name, email, phone, city) values ('candidate', 'Sem Historico', 'U4@teste.local', '71999990000', 'Salvador');
insert into services (id, company_id, professional_id, modality_id, origin, origin_region_id, starts_at, due_at, unit_price_cents, units, status, created_by)
  values ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000005', 2, 'Local de teste', 1, now(), now() + interval '1 day', 10000, 1, 'in_progress', '00000000-0000-0000-0000-000000000002');
insert into storage.objects (bucket_id, name) values ('documents', 'professional/20000000-0000-0000-0000-000000000004/a.pdf'), ('documents', 'professional/20000000-0000-0000-0000-000000000005/b.pdf');
set local role authenticated;

select pg_temp.login(1);
select throws_ok('select start_account_deletion()', 'P0001', 'staff_account', 'equipe sai pelo administrador');
select pg_temp.login(5);
select throws_ok('select start_account_deletion()', 'P0001', 'open_services', 'serviço em andamento impede');
select pg_temp.login(4);
select throws_ok('select finish_account_deletion()', '42501', null, 'não pula a primeira etapa');
select is(private.deleting_account(), false, 'antes do pedido, não pode apagar arquivos');
select results_eq('select start_account_deletion()', $$ values (array['professional/20000000-0000-0000-0000-000000000004/a.pdf']) $$, 'lista só os próprios arquivos');
select is(private.deleting_account(), true, 'o pedido libera a remoção dos arquivos');
select is((select status::text from professionals), 'pending', 'cadastro sai das ofertas durante a exclusão');
select throws_ok('select finish_account_deletion()', 'P0001', 'files_left', 'exige arquivos removidos');
select throws_ok('select * from account_deletions', '42501', null, 'pedidos não são lidos pelo navegador');
reset role;
set local storage.allow_delete_query = 'true';
delete from storage.objects where name like 'professional/20000000-0000-0000-0000-000000000004/%';
set local role authenticated;
select lives_ok('select finish_account_deletion()', 'conta sem histórico é apagada');
reset role;
select is((select count(*)::int from professionals where cpf = '52998224725') + (select count(*)::int from auth.users where id = '00000000-0000-0000-0000-000000000004') + (select count(*)::int from contact_requests where lower(email) = 'u4@teste.local'), 0, 'nada pessoal permanece');
select is((select count(*)::int from audit_log where old_data::text || coalesce(new_data::text, '') ilike '%Sem Historico%' or new_data::text ilike '%Sem Historico%'), 0, 'auditoria sem dados pessoais');
select is((select count(*)::int from audit_log where action = 'erase'), 1, 'a exclusão fica registrada');
select throws_ok($$ update audit_log set new_data = null $$, 'P0001', null, 'auditoria continua imutável');
select throws_ok($$ delete from audit_log $$, 'P0001', null, 'auditoria não é apagada');

update services set status = 'paid';
delete from storage.objects where name like 'professional/20000000-0000-0000-0000-000000000005/%';
set local role authenticated;
select pg_temp.login(5);
select lives_ok('select start_account_deletion()', 'com histórico, sem pendência');
select lives_ok('select finish_account_deletion()', 'conta com histórico é encerrada');
reset role;
select results_eq($$ select full_name, cpf, phone, user_id, status::text from professionals $$, $$ values ('Com Historico', '11144477735', null::text, null::uuid, 'suspended') $$, 'fica só a identificação do serviço');
set local role authenticated;
select pg_temp.login(2);
select lives_ok('select start_account_deletion()', 'um dos usuários da empresa sai');
select lives_ok('select finish_account_deletion()', 'e a exclusão termina');
reset role;
select is((select status::text from companies), 'approved', 'empresa continua com o outro usuário');
select is((select count(*)::int from services where created_by is not null), 0, 'serviço continua, sem o autor');
select * from finish();
rollback;
