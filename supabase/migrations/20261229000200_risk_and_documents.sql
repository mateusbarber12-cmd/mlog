-- Currículo e carteira de trabalho no cadastro de motorista e ajudante, e registro da consulta feita na gerenciadora de risco.
insert into public.document_types (name, kinds, has_expiry, required) values
  ('Currículo', '{driver,helper}', false, true), ('Carteira de Trabalho Digital', '{driver,helper}', false, true);

-- A regra nasce desligada: só vale depois que houver gerenciadora contratada.
create table public.risk_settings (
  id boolean primary key default true check (id),
  provider text check (char_length(provider) between 2 and 120),
  required_kinds public.professional_kind[] not null default '{}',
  updated_at timestamptz not null default now(),
  check (cardinality(required_kinds) = 0 or provider is not null)
);
insert into public.risk_settings default values;

-- Cada consulta é uma linha nova; o histórico não é alterado.
create table public.risk_checks (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professionals on delete cascade,
  provider text not null,
  result text not null check (result in ('adequate', 'incomplete', 'divergent')),
  protocol text not null check (char_length(protocol) between 2 and 80),
  checked_on date not null,
  expires_on date,
  note text check (char_length(note) <= 500),
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  check ((result = 'adequate') = (expires_on is not null)),
  check (expires_on >= checked_on)
);
create index on public.risk_checks (professional_id, created_at desc);
alter table public.risk_settings enable row level security;
alter table public.risk_checks enable row level security;
revoke all on public.risk_settings, public.risk_checks from anon, authenticated;
grant select on public.risk_settings, public.risk_checks to authenticated;
create policy ops_read on public.risk_settings for select to authenticated using ((select private.is_ops()));
create policy ops_read on public.risk_checks for select to authenticated using ((select private.is_ops()));
create trigger audit after insert or update or delete on public.risk_settings for each row execute function private.audit();
create trigger audit after insert or update or delete on public.risk_checks for each row execute function private.audit();

create function private.risk_ok(p public.professionals, p_kinds public.professional_kind[], p_day date) returns boolean language sql stable security definer set search_path = '' as $$
  select p.is_test or not (select required_kinds && p_kinds from public.risk_settings)
    or coalesce((select k.result = 'adequate' and k.expires_on >= p_day from public.risk_checks k where k.professional_id = p.id order by k.created_at desc, k.id desc limit 1), false) $$;

create function public.save_risk_settings(p_provider text, p_kinds public.professional_kind[]) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if cardinality(coalesce(p_kinds, '{}')) > 0 and char_length(trim(coalesce(p_provider, ''))) < 2 then perform private.fail('missing_risk_provider'); end if;
  if not coalesce(p_kinds, '{}') <@ array['driver', 'helper', 'carrier']::public.professional_kind[] then perform private.fail('wrong_kind'); end if;
  update public.risk_settings set provider = nullif(trim(p_provider), ''), required_kinds = coalesce(p_kinds, '{}'), updated_at = now() where id;
end $$;

create function public.record_risk_check(p_professional uuid, p_result text, p_protocol text, p_checked date, p_expires date, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare who text := (select provider from public.risk_settings);
begin
  perform private.require_ops();
  if who is null then perform private.fail('missing_risk_provider'); end if;
  if p_result is null or p_result not in ('adequate', 'incomplete', 'divergent') or char_length(trim(coalesce(p_protocol, ''))) < 2 then perform private.fail('invalid_risk_check'); end if;
  if p_checked is null or p_checked > private.today() or p_checked < private.today() - 90 then perform private.fail('invalid_date'); end if;
  if p_result = 'adequate' and (p_expires is null or p_expires < private.today() or p_expires > p_checked + 366) then perform private.fail('invalid_expiry'); end if;
  perform 1 from public.professionals where id = p_professional for update;
  if not found then perform private.fail('not_found'); end if;
  insert into public.risk_checks (professional_id, provider, result, protocol, checked_on, expires_on, note)
    values (p_professional, who, p_result, trim(p_protocol), p_checked, case when p_result = 'adequate' then p_expires end, nullif(trim(p_note), ''));
  if p_result <> 'adequate' then
    perform private.notify_professional(p_professional, null, 'Sua análise de risco precisa de atenção', 'Fale com a Mlog para saber o que corrigir. Você pode pedir a revisão do resultado.');
  end if;
end $$;

CREATE OR REPLACE FUNCTION private.eligibility(s services, p professionals)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m public.service_modalities; last_day date := (coalesce(s.due_at, s.starts_at) at time zone 'America/Bahia')::date;
begin
  select * into strict m from public.service_modalities where id = s.modality_id;
  if p.status <> 'approved' then return 'not_approved'; end if;
  if p.is_test <> (select is_test from public.companies where id = s.company_id) then return 'test_mismatch'; end if;
  if not m.worker_kind = any (p.kinds) then return 'wrong_kind'; end if;
  if not exists (select 1 from public.professional_regions where professional_id = p.id and region_id = s.origin_region_id) then return 'wrong_region'; end if;
  if m.kind <> 'helper_daily' then
    if p.cnh_expires_on is null or p.cnh_expires_on < last_day then return 'cnh_expired'; end if;
    if not private.cnh_ok(p.cnh_category, (select cnh from public.vehicle_types where id = s.vehicle_type_id)) then return 'wrong_cnh'; end if;
  end if;
  if not private.risk_ok(p, array[m.worker_kind], last_day) then return 'risk_pending'; end if;
  if m.requires_rntrc and p.rntrc is null then return 'missing_rntrc'; end if;
  if m.kind = 'freight' and not exists (select 1 from public.vehicles v where v.owner_professional_id = p.id and private.vehicle_ok(v, s)) then
    return 'missing_vehicle';
  end if;
  if exists (select 1 from public.services o where o.professional_id = p.id and o.id <> s.id and o.status in ('awaiting_pickup', 'in_progress')
      and tstzrange(o.starts_at, coalesce(o.due_at, o.starts_at), '[]') && tstzrange(s.starts_at, coalesce(s.due_at, s.starts_at), '[]')) then return 'busy'; end if;
  return null;
end $function$;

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
  if not private.risk_ok(p, p.kinds, private.today()) then
    r := r || case when (select k.result from public.risk_checks k where k.professional_id = p.id order by k.created_at desc, k.id desc limit 1) <> 'adequate' then 'Análise de risco: fale com a Mlog' else 'Análise de risco: em análise' end;
  end if;
  return r;
end $function$;

CREATE OR REPLACE FUNCTION public.finish_account_deletion()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := auth.uid(); pid uuid; cid uuid; mail text; ids text[]; keep_pro boolean; keep_co boolean;
begin
  if not private.deleting_account() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform private.check_deletion(uid);
  if exists (select 1 from private.account_files(uid)) then perform private.fail('files_left'); end if;
  select id into pid from public.professionals where user_id = uid;
  cid := private.sole_company(uid);
  select lower(email) into mail from auth.users where id = uid and email_confirmed_at is not null;
  keep_pro := exists (select 1 from public.services where professional_id = pid) or exists (select 1 from public.ledger_entries e join public.ledger_accounts a on a.id = e.account_id where a.professional_id = pid);
  keep_co := exists (select 1 from public.services where company_id = cid) or exists (select 1 from public.ledger_entries e join public.ledger_accounts a on a.id = e.account_id where a.company_id = cid) or exists (select 1 from public.company_contracts where company_id = cid);
  select array_agg(x) into ids from (
    select uid::text x union select pid::text union select cid::text
    union select id::text from public.professional_documents where professional_id = pid union select id::text from public.payment_accounts where professional_id = pid
    union select id::text from public.risk_checks where professional_id = pid
    union select id::text from public.vehicles where owner_professional_id = pid or owner_company_id = cid
    union select d.id::text from public.vehicle_documents d join public.vehicles v on v.id = d.vehicle_id where v.owner_professional_id = pid or v.owner_company_id = cid) i where x is not null;

  delete from public.contact_requests where lower(email) = mail;
  delete from public.professional_documents where professional_id = pid;
  delete from public.risk_checks where professional_id = pid;
  delete from public.professional_regions where professional_id = pid;
  delete from public.payment_accounts a where professional_id = pid and not exists (select 1 from public.payments where payment_account_id = a.id) and not exists (select 1 from public.partner_operations where payment_account_id = a.id);
  update public.payment_accounts set active = false where professional_id = pid and active;
  delete from public.vehicle_documents d using public.vehicles v where v.id = d.vehicle_id and (v.owner_professional_id = pid or v.owner_company_id = cid);
  delete from public.vehicles v where (owner_professional_id = pid or owner_company_id = cid) and not exists (select 1 from public.services where vehicle_id = v.id);
  update public.vehicles set active = false where (owner_professional_id = pid or owner_company_id = cid) and active;
  update public.services set created_by = null where created_by = uid;
  update public.service_occurrences set created_by = null where created_by = uid;
  update public.service_proofs set created_by = null where created_by = uid;
  update public.service_reviews set created_by = null where created_by = uid;

  if keep_pro then
    update public.professionals set user_id = null, phone = null, email = null, city = null, state = null, cnh_number = null, cnh_category = null, cnh_expires_on = null, rntrc = null, notes = null,
      status = 'suspended', review_note = 'Conta excluída a pedido da pessoa' where id = pid;
  else
    delete from public.service_applications where professional_id = pid;
    delete from public.ledger_accounts where professional_id = pid;
    delete from public.professionals where id = pid;
  end if;
  delete from public.company_members where user_id = uid;
  delete from public.company_accounts where company_id = cid;
  if keep_co then
    update public.companies set contact_name = null, phone = null, email = null, notes = null, credit_limit_cents = 0, status = 'suspended', review_note = 'Conta excluída a pedido da empresa' where id = cid;
  else
    delete from public.fee_rules where company_id = cid;
    delete from public.commercial_rules where company_id = cid;
    delete from public.ledger_accounts where company_id = cid;
    delete from public.companies where id = cid;
  end if;
  delete from auth.users where id = uid;

  perform set_config('mlog.erasing', 'on', true);
  update public.audit_log set old_data = null, new_data = null
    where (record_id = any (ids) or old_data ->> 'user_id' = uid::text or new_data ->> 'user_id' = uid::text) and (old_data is not null or new_data is not null);
  perform set_config('mlog.erasing', 'off', true);
  insert into public.audit_log (action, table_name, record_id) values ('erase', 'accounts', coalesce(pid, cid, uid)::text);
end $function$;

revoke execute on function private.risk_ok from public, anon;
revoke execute on function public.save_risk_settings, public.record_risk_check from public, anon;
grant execute on function public.save_risk_settings, public.record_risk_check to authenticated;
