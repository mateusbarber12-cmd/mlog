-- Aviso na hora em que a oferta é publicada e perfis prontos para teste.

create table private.offer_notices (
  service_id uuid not null references public.services on delete cascade,
  professional_id uuid not null references public.professionals on delete cascade,
  created_at timestamptz not null default now(),
  primary key (service_id, professional_id)
);
create index on private.offer_notices (professional_id);
alter table private.offer_notices enable row level security;

create function private.offer_line(s public.services) returns text language sql stable security definer set search_path = '' as $$
  select m.name || ' em ' || r.city || ', ' || to_char(s.starts_at at time zone 'America/Bahia', 'DD/MM') || ': R$ ' || replace(to_char(s.unit_price_cents * s.units / 100.0, 'FM999999990.00'), '.', ',')
  from public.service_modalities m, public.regions r where m.id = s.modality_id and r.id = s.origin_region_id $$;

-- Avisa quem pode fazer o serviço. Várias cargas publicadas juntas viram um aviso só.
create function private.notify_offers(ids uuid[]) returns integer language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  with fit as (
    select s.id sid, p.id pid, p.user_id, s.starts_at, private.offer_line(s) line
    from public.services s join public.companies c on c.id = s.company_id join public.service_modalities m on m.id = s.modality_id
      join public.professional_regions pr on pr.region_id = s.origin_region_id
      join public.professionals p on p.id = pr.professional_id and p.status = 'approved' and p.user_id is not null and p.is_test = c.is_test and m.worker_kind = any (p.kinds)
    where s.id = any (ids) and s.status = 'available' and private.eligibility(s, p) is null
  ), noted as (
    insert into private.offer_notices (service_id, professional_id) select sid, pid from fit on conflict do nothing returning service_id, professional_id
  ), ranked as (
    select f.*, row_number() over (partition by f.user_id order by f.starts_at, f.sid) rn from fit f join noted o on o.service_id = f.sid and o.professional_id = f.pid
  )
  insert into public.notifications (user_id, title, body)
  select user_id, case count(*) when 1 then 'Nova oferta para você' else count(*) || ' ofertas novas para você' end,
    string_agg(line, E'\n' order by rn) filter (where rn <= 5) || case when count(*) > 5 then E'\nVeja todas em Ofertas.' else '' end
  from ranked group by user_id;
  get diagnostics n = row_count;
  return n;
end $$;

alter function public.publish_service(jsonb) set schema private;
alter function private.publish_service(jsonb) rename to publish_one;
create function public.publish_service(d jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare sid uuid := private.publish_one(d);
begin
  perform private.notify_offers(array[sid]);
  return sid;
end $$;
create or replace function public.publish_loads(p_common jsonb, p_loads jsonb) returns uuid[] language plpgsql security definer set search_path = '' as $$
declare l jsonb; ids uuid[] := '{}';
begin
  if jsonb_typeof(p_loads) is distinct from 'array' or jsonb_array_length(p_loads) not between 1 and 30 then perform private.fail('invalid_loads'); end if;
  if jsonb_array_length(p_loads) > 1 and nullif(p_common ->> 'wanted_vehicle', '') is not null then perform private.fail('invalid_loads'); end if;
  if not exists (select 1 from public.service_modalities where id = (p_common ->> 'modality_id')::bigint and kind = 'freight') then perform private.fail('invalid_modality'); end if;
  for l in select value from jsonb_array_elements(p_loads) loop ids := ids || private.publish_one(p_common || l); end loop;
  perform private.notify_offers(ids);
  return ids;
end $$;

-- Oferta nova vai depois dos avisos de serviço na fila de e-mails, e várias esperando viram um e-mail só.
create or replace function private.email_notification() returns trigger language plpgsql security definer set search_path = '' as $$
declare offer boolean := new.title ~ '(^Nova oferta|^[0-9]+ ofertas novas) para você$';
begin
  insert into private.email_items (user_id, notification_id, title, body, path, due_at, priority, dedupe)
  values (new.user_id, case when not offer then new.id end, new.title, new.body, case when offer then '/conta/ofertas' when new.service_id is not null then '/conta/servicos/' || new.service_id when new.title like 'Repasse%' then '/conta/extrato' when new.title like 'Reembolso%' then '/conta/extrato/reembolsos' when new.title like 'Crédito%' then '/conta/extrato/saldo'
    when new.title like 'Contrato%' then '/conta/contrato' else '/conta' end, now() + interval '1 minute', case when offer then 3 else 2 end, case when offer then 'offers' end)
  on conflict (user_id, dedupe) where batch_id is null and dedupe is not null do update set title = 'Ofertas novas para você', body = left(private.email_items.body || E'\n' || excluded.body, 1000);
  return null;
end $$;

-- O resumo da manhã fica só para quem ainda não foi avisado, como quem foi aprovado depois da publicação.
create or replace function private.queue_offer_digest() returns integer language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  with fit as (
    select p.id pid, p.user_id, s.id sid, s.starts_at, private.offer_line(s) line
    from public.professionals p join public.profiles f on f.id = p.user_id and f.active and f.email_alerts
      join public.services s on s.status in ('available', 'negotiating') and s.starts_at > now() and s.created_at > now() - interval '24 hours'
    where p.status = 'approved' and not exists (select 1 from public.service_applications a where a.service_id = s.id and a.professional_id = p.id)
      and not exists (select 1 from private.offer_notices o where o.service_id = s.id and o.professional_id = p.id) and private.eligibility(s, p) is null
  ), noted as (insert into private.offer_notices (service_id, professional_id) select sid, pid from fit on conflict do nothing),
  ranked as (select *, row_number() over (partition by user_id order by starts_at, sid) rn from fit)
  insert into private.email_items (user_id, title, body, path, priority, dedupe)
  select user_id, case count(*) when 1 then '1 oferta nova para você' else count(*) || ' ofertas novas para você' end,
    string_agg(line, E'\n' order by rn) filter (where rn <= 5) || case when count(*) > 5 then E'\nVeja todas na plataforma.' else '' end, '/conta/ofertas', 3, 'offers'
  from ranked group by user_id
  on conflict (user_id, dedupe) where batch_id is null and dedupe is not null do update set title = 'Ofertas novas para você', body = left(private.email_items.body || E'\n' || excluded.body, 1000);
  get diagnostics n = row_count;
  delete from private.email_items where created_at < now() - interval '90 days';
  delete from private.email_batches where created_at < now() - interval '90 days';
  delete from cron.job_run_details where end_time < now() - interval '3 days';
  return n;
end $$;

-- Perfil pronto para teste: documento que não pertence a ninguém, sem arquivo e sem dinheiro real.
create function public.create_test_profile(p_user uuid, p_kind text) returns uuid language plpgsql security definer set search_path = '' as $$
declare nm text; pid uuid; code text; doc text;
begin
  perform private.require_admin();
  select f.full_name into nm from public.profiles f join auth.users u on u.id = f.id and u.email_confirmed_at is not null where f.id = p_user and f.active for update of f;
  if not found then perform private.fail('not_confirmed'); end if;
  if exists (select 1 from public.staff_roles where user_id = p_user) or exists (select 1 from public.company_members where user_id = p_user)
    or exists (select 1 from public.professionals where user_id = p_user) then perform private.fail('already_registered'); end if;
  nm := left(coalesce(nullif(trim(nm), ''), 'Pessoa'), 90) || ' (teste)';
  loop code := lpad(floor(random() * 1e7)::int::text, 7, '0'); exit when not exists (select 1 from public.companies where cnpj = 'TESTE' || code || '00') and not exists (select 1 from public.professionals where business_cnpj = 'TESTE' || code || '00'); end loop;
  if p_kind = 'company' then
    insert into public.companies (legal_name, cnpj, status, is_test) values (nm, 'TESTE' || code || '00', 'approved', true) returning id into pid;
    insert into public.company_members (company_id, user_id) values (pid, p_user);
    return pid;
  end if;
  if p_kind is null or p_kind not in ('helper', 'driver', 'carrier') then perform private.fail('not_found'); end if;
  -- CPF com dígito verificador errado de propósito.
  loop doc := lpad(floor(random() * 1e11)::bigint::text, 11, '0'); exit when not private.valid_cpf(doc) and not exists (select 1 from public.professionals where cpf = doc); end loop;
  insert into public.professionals (user_id, kinds, full_name, cpf, business_cnpj, status, is_test, cnh_category, cnh_expires_on, rntrc)
  values (p_user, array[p_kind]::public.professional_kind[], nm, doc, 'TESTE' || code || '00', 'approved', true,
    case when p_kind <> 'helper' then 'AE' end, case when p_kind <> 'helper' then private.today() + 365 end, case when p_kind = 'carrier' then '000000000' end) returning id into pid;
  insert into public.professional_regions (professional_id, region_id) select pid, id from public.regions where active and state = 'BA';
  -- Um veículo de cada tipo, para qualquer carga de teste servir.
  if p_kind = 'carrier' then
    insert into public.vehicles (vehicle_type_id, plate, capacity_kg, owner_professional_id)
    select t.id, 'TST' || (n % 10) || chr(65 + ((n / 10) % 26)::int) || lpad(((n / 260) % 100)::text, 2, '0'), 60000, pid
    from (select id, (code::int + row_number() over (order by id)) n from public.vehicle_types where active) t;
  end if;
  return pid;
end $$;
revoke all on function public.publish_service(jsonb), public.create_test_profile(uuid, text) from public, anon;
grant execute on function public.publish_service(jsonb), public.create_test_profile(uuid, text) to authenticated;
revoke all on function private.publish_one(jsonb), private.notify_offers(uuid[]), private.offer_line(public.services) from public, anon, authenticated;

-- Veículo e documentos de conta de teste não são conferidos. Ela só trabalha com outras contas de teste.
create or replace function private.has_crlv(v public.vehicles, until date) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vehicle_documents d where d.vehicle_id = v.id and d.status = 'approved' and (d.expires_on is null or d.expires_on >= until))
    or exists (select 1 from public.professionals p where p.id = v.owner_professional_id and p.is_test) $$;

-- Ao voltar para conta real, o profissional passa de novo pela análise de documentos.
CREATE OR REPLACE FUNCTION public.professional_pending(p_id uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p public.professionals; r text[];
begin
  if not private.is_staff() and p_id is distinct from private.my_professional() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into strict p from public.professionals where id = p_id;
  if p.is_test then return '{}'; end if;
  select coalesce(array_agg(t.name || case when x.id is null then ': falta enviar' when x.status = 'pending' then ': em análise'
      when x.status = 'rejected' then ': recusado, envie outro' else ': vencido' end order by t.id), '{}') into r
  from public.document_types t left join lateral (select * from public.professional_documents pd
    where pd.professional_id = p.id and pd.document_type_id = t.id order by pd.created_at desc, pd.id limit 1) x on true
  where t.active and t.required and t.kinds && p.kinds
    and (x.id is null or x.status <> 'approved' or x.expires_on < private.today());
  if p.kinds && array['driver', 'carrier']::public.professional_kind[] and p.cnh_expires_on < private.today() then r := r || 'CNH vencida nos dados do cadastro'::text; end if;
  if 'carrier' = any (p.kinds) then
    if p.rntrc is null then r := r || 'RNTRC não informado'::text; end if;
    if not exists (select 1 from public.vehicles where owner_professional_id = p.id and active) then r := r || 'Veículo não cadastrado'::text;
    elsif not exists (select 1 from public.vehicles v where v.owner_professional_id = p.id and v.active and private.has_crlv(v, private.today())) then
      r := r || case when exists (select 1 from public.vehicles v join public.vehicle_documents d on d.vehicle_id = v.id where v.owner_professional_id = p.id and v.active and d.status = 'pending') then 'CRLV do veículo: em análise' else 'CRLV do veículo: falta enviar' end;
    end if;
  end if;
  if p.business_cnpj is null then r := r || 'CNPJ ou MEI não informado'::text; end if;
  if not exists (select 1 from public.professional_regions where professional_id = p.id) then r := r || 'Nenhuma cidade de atendimento escolhida'::text; end if;
  if not exists (select 1 from public.payment_accounts where professional_id = p.id and active) then r := r || 'Conta para recebimento não informada'::text; end if;
  return r;
end $function$
;
CREATE OR REPLACE FUNCTION private.start_payout(sid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services; mode text; cents bigint; acc uuid; oid uuid; free bigint; why text;
begin
  select * into strict s from public.services where id = sid;
  select private.money_mode(is_test) into mode from public.companies where id = s.company_id;
  if mode not in ('simulation', 'live') then return; end if;
  perform 1 from public.professionals where id = s.professional_id for update;
  select sum(i.cents) into cents from private.payable_items(s.professional_id) i where i.service_id = sid;
  if cents is null then return; end if;
  select id into acc from public.payment_accounts where professional_id = s.professional_id and active;
  free := private.balance(private.account('professional_payable', null, s.professional_id)) - coalesce((select sum(amount_cents) from public.partner_operations where kind = 'payout' and professional_id = s.professional_id and status in ('pending', 'processing')), 0);
  why := case when acc is null and not exists (select 1 from public.professionals where id = s.professional_id and business_cnpj like 'TESTE%') then 'O profissional não tem conta para receber.' when free < cents then 'Há valor bloqueado no saldo do profissional.' end;
  insert into public.partner_operations (kind, environment, provider, status, amount_cents, professional_id, service_id, payment_account_id, attempts, last_error)
    values ('payout', mode, case mode when 'simulation' then 'simulador' else (select provider from public.payment_settings) end, case when why is not null then 'failed' when mode = 'live' then 'pending' else 'processing' end, cents, s.professional_id, sid, acc, case when why is null then 1 else 0 end, why) returning id into oid;
  insert into public.partner_attempts (operation_id, outcome, detail) values (oid, case when why is null then 'requested' else 'failed' end, why);
end $function$
;
CREATE OR REPLACE FUNCTION public.set_test_account(p_company uuid, p_professional uuid, p_test boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.require_admin();
  if (p_company is null) = (p_professional is null) then perform private.fail('not_found'); end if;
  perform 1 from public.companies where id = p_company for update;
  perform 1 from public.professionals where id = p_professional for update;
  if exists (select 1 from public.services where (company_id = p_company or professional_id = p_professional) and status not in ('available', 'negotiating', 'paid', 'cancelled'))
    or exists (select 1 from public.ledger_accounts a where (a.company_id = p_company or a.professional_id = p_professional) and private.balance(a.id) <> 0)
    or exists (select 1 from public.credit_requests where company_id = p_company and status in ('open', 'waiting_payment')) then perform private.fail('account_in_use'); end if;
  if not p_test and (exists (select 1 from public.companies where id = p_company and cnpj like 'TESTE%') or exists (select 1 from public.professionals where id = p_professional and business_cnpj like 'TESTE%')) then perform private.fail('account_test_only'); end if;
  -- Histórico real e simulado não se misturam na mesma conta.
  if exists (select 1 from public.ledger_transactions t join public.ledger_entries e on e.transaction_id = t.id join public.ledger_accounts a on a.id = e.account_id
    where (a.company_id = p_company or a.professional_id = p_professional) and t.simulated <> p_test and t.kind in ('deposit', 'company_refund', 'payout', 'service_confirmed', 'refund_hold')) then perform private.fail('account_history'); end if;
  update public.companies set is_test = p_test where id = p_company;
  update public.professionals set is_test = p_test, status = case when is_test and not p_test and status = 'approved' then 'pending' else status end where id = p_professional;
end $function$
;
