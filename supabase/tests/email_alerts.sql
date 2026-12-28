begin;
set local timezone to 'America/Bahia';
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(28);
-- O envio agendado usa esta trava: sem ela, o teste disputaria com a execução de cada minuto.
select pg_advisory_xact_lock(727001);
set local session_replication_role = replica;
truncate companies, professionals, contact_requests, notifications, private.email_items, private.email_batches cascade;
delete from staff_roles;
set local session_replication_role = origin;
update payment_settings set partner_name = 'Parceiro Teste', manual_enabled = true, provider = null; -- registro manual ligado
delete from vault.secrets where name = 'resend_api_key';
grant usage on schema extensions to authenticated, anon;
insert into auth.users (id, email, email_confirmed_at) select ('00000000-0000-0000-0000-00000000000' || i)::uuid, 'a' || i || '@teste.local', now() from generate_series(1, 5) i;
insert into staff_roles values ('00000000-0000-0000-0000-000000000001', 'admin'), ('00000000-0000-0000-0000-000000000001', 'operations'), ('00000000-0000-0000-0000-000000000005', 'finance');
create function pg_temp.login(i int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || i, 'role', 'authenticated', 'aal', 'aal2')::text, true) $$;

insert into contact_requests (kind, name, email, phone, city) values ('candidate', 'Ana <b>', 'ana@teste.local', '71999990000', 'Salvador');
select is((select count(*)::int from private.email_items), 1, 'contato avisa a operação uma vez, sem o financeiro');
select ok((select due_at > now() + interval '10 minutes' from private.email_items), 'contato comum espera para agrupar');
insert into contact_requests (kind, name, email, phone, city, company_name, quote_services, quote_people, quote_schedule)
  values ('outsourcing', 'Rui', 'rui@teste.local', '71999990001', 'Salvador', 'Empresa X', array['x'], 3, 'x');
select is((select priority::int from private.email_items where title like '%cotação%'), 1, 'cotação é urgente');

select pg_temp.login(2);
insert into professionals (id, user_id, kinds, full_name, cpf, status) values ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', '{helper}', 'Ajudante T', '52998224725', 'pending');
insert into professional_documents (professional_id, document_type_id, storage_path) select '20000000-0000-0000-0000-000000000002', id, 'professional/20000000-0000-0000-0000-000000000002/' || id from document_types limit 2;
select is((select count(*)::int from private.email_items where dedupe like 'professional:%'), 1, 'cadastro e documentos viram um aviso só');
insert into companies (id, legal_name, cnpj, status) values ('10000000-0000-0000-0000-000000000001', 'Empresa T', '11222333000181', 'pending');
insert into company_members (company_id, user_id) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003');
select is((select count(*)::int from private.email_items where dedupe like 'company:%'), 1, 'empresa nova avisa a operação');

select pg_temp.login(1);
update professional_documents set status = 'rejected', review_note = 'Foto cortada' where id = (select id from professional_documents limit 1);
select is((select body from notifications where title like 'Documento recusado%'), 'Foto cortada', 'documento recusado leva o motivo');
update professionals set status = 'approved'; update companies set status = 'approved';
select is((select count(*)::int from notifications where title = 'Cadastro aprovado'), 2, 'aprovação avisa empresa e profissional');
select is((select count(*)::int from private.email_items where notification_id is not null), 3, 'todo aviso da plataforma entra na fila');

insert into professional_regions (professional_id, region_id) values ('20000000-0000-0000-0000-000000000002', 1);
insert into services (company_id, modality_id, origin, origin_region_id, starts_at, due_at, unit_price_cents, units, status)
  select '10000000-0000-0000-0000-000000000001', m.id, 'Local de teste', r, now() + interval '2 days', now() + interval '3 days', 12550, 2, 'available'
  from (select id from service_modalities where kind = 'helper_daily' order by id limit 1) m, (values (1), (1), (2)) v(r);
select is(private.queue_offer_digest(), 1, 'resumo só para quem tem oferta');
select is((select title from private.email_items where dedupe = 'offers'), '2 ofertas novas para você', 'conta só as ofertas da cidade dele');
select matches((select body from private.email_items where dedupe = 'offers'), 'R\$ 251,00', 'mostra o valor total');
select lives_ok('select private.queue_offer_digest()', 'repetir o resumo não duplica');
select is((select count(*)::int from private.email_items where dedupe = 'offers'), 1, 'um resumo na fila');

select is(private.send_email_alerts(), 0, 'sem chave, nada é enviado');
select is((select count(*)::int from private.email_batches), 0, 'sem chave, nenhum lote');
select vault.create_secret('re_teste', 'resend_api_key');
update private.email_items set due_at = now() - interval '1 minute';
select is(private.send_email_alerts(), 2, 'no máximo dois e-mails por minuto');
select is((select count(*)::int from net.http_request_queue where url = 'https://api.resend.com/emails'), 2, 'pedidos vão ao Resend');
select ok((select payload ->> 'html' like '%Ana &lt;b&gt;%' and payload ->> 'html' not like '%<b>%' from private.email_batches where user_id = '00000000-0000-0000-0000-000000000001'), 'texto das pessoas não vira HTML');
select matches((select payload ->> 'subject' from private.email_batches where user_id = '00000000-0000-0000-0000-000000000001'), '^Nova cotação de terceirização e mais 3 avisos$', 'assunto começa pelo mais urgente');
insert into notifications (user_id, title) values ('00000000-0000-0000-0000-000000000001', 'Outro');
update private.email_items set due_at = now() - interval '1 minute' where batch_id is null;
select is((select count(*)::int from private.email_batches where user_id = '00000000-0000-0000-0000-000000000001'), 1, 'agrupa em intervalos de dez minutos');
insert into net._http_response (id, status_code) select request_id, 200 from private.email_batches where user_id = '00000000-0000-0000-0000-000000000001';
insert into net._http_response (id, status_code, content) select request_id, 422, 'invalido' from private.email_batches where user_id <> '00000000-0000-0000-0000-000000000001';
select lives_ok('select private.send_email_alerts()', 'confere as respostas');
select results_eq('select status, payload is null from private.email_batches where status <> ''sending'' order by status desc', $$ values ('sent', true), ('failed', true) $$, 'marca enviado e recusado, sem guardar o texto');

insert into notifications (user_id, title) values ('00000000-0000-0000-0000-000000000005', 'Lido logo');
set local role authenticated;
select pg_temp.login(5);
select lives_ok('select read_notifications()', 'lê na plataforma');
select throws_ok('select * from private.email_items', '42501', null, 'fila não é lida pelo navegador');
select throws_ok('select private.send_email_alerts()', '42501', null, 'envio não é acionado pelo navegador');
select lives_ok('select set_email_alerts(false)', 'a pessoa desliga os e-mails');
reset role;
select private.send_email_alerts();
select is((select count(*)::int from private.email_items where user_id = '00000000-0000-0000-0000-000000000005'), 0, 'lido ou desligado sai da fila');
select results_eq('select count(*)::int from profiles where not email_alerts', 'values (1)', 'só mudou a própria preferência');
select * from finish();
rollback;
