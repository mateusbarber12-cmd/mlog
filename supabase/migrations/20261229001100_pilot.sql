-- Dinheiro real: o administrador abre para todas as empresas ou só para as escolhidas, com limite.
-- Ligar não afirma que o parceiro, o advogado ou o contador validaram nada: registra que a Mlog decidiu começar sem isso.
alter table public.payment_settings add column pilot boolean not null default false, add column pilot_since timestamptz, add column pilot_total_cents bigint not null default 20000 check (pilot_total_cents > 0);
create table public.pilot_companies (company_id uuid primary key references public.companies(id) on delete cascade, added_by uuid references auth.users(id) on delete set null default auth.uid(), created_at timestamptz not null default now());
alter table public.pilot_companies enable row level security;
revoke all on public.pilot_companies from anon, authenticated;
grant select on public.pilot_companies to authenticated;
create policy finance on public.pilot_companies for select to authenticated using ((select private.has_role('admin', 'finance')));
create trigger audit after insert or update or delete on public.pilot_companies for each row execute function private.audit();

-- Entrada de dinheiro e publicação olham a empresa. Pagamento e reembolso do que já entrou nunca dependem da lista.
create function private.money_mode(p_company uuid) returns text language sql stable security definer set search_path = '' as $$
  select case when not c.is_test and s.provider is not null and s.pilot and not exists (select 1 from public.pilot_companies where company_id = c.id) then 'blocked' else private.money_mode(c.is_test) end
    from public.companies c, public.payment_settings s where c.id = p_company $$;
revoke all on function private.money_mode(uuid) from public, anon, authenticated;

create function public.set_pilot_company(p_company uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_on then
    if not exists (select 1 from public.companies where id = p_company and status = 'approved' and not is_test) then perform private.fail('pilot_company'); end if;
    insert into public.pilot_companies (company_id) values (p_company) on conflict do nothing;
  else delete from public.pilot_companies where company_id = p_company; end if;
end $$;

-- Sem empresa, vale para todas. Com empresa, começa só com ela e tem limite no total.
create function public.start_live(p_company uuid, p_max_cents bigint, p_total_cents bigint, p_carrier boolean, p_ack boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if not coalesce(p_ack, false) then perform private.fail('pilot_ack'); end if;
  if p_max_cents is null or p_max_cents not between 500 and 100000000 then perform private.fail('invalid_amount'); end if;
  if p_company is not null and (p_total_cents is null or p_total_cents not between p_max_cents and 100000000) then perform private.fail('pilot_amount'); end if;
  if not exists (select 1 from vault.decrypted_secrets where name = 'partner_webhook_key') then perform private.fail('partner_missing'); end if;
  if p_company is not null then perform public.set_pilot_company(p_company, true); end if;
  update public.payment_settings set provider = 'asaas', partner_name = 'Asaas', manual_enabled = false, live_paused = false, live_since = coalesce(live_since, now()), pilot = p_company is not null, pilot_since = case when p_company is not null then now() end,
    live_max_deposit_cents = p_max_cents, pilot_total_cents = coalesce(p_total_cents, pilot_total_cents), live_carrier = coalesce(p_carrier, false), updated_at = now() where id and provider is null;
  if not found then perform private.fail('request_changed'); end if;
end $$;

create function public.open_to_all() returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.payment_settings set pilot = false, updated_at = now() where id and pilot and provider = 'asaas';
  if not found then perform private.fail('request_changed'); end if;
end $$;

create function public.set_pilot_limits(p_paused boolean, p_max_cents bigint, p_total_cents bigint, p_carrier boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_max_cents is null or p_total_cents is null or p_max_cents not between 500 and 100000000 or p_total_cents not between p_max_cents and 100000000 then perform private.fail('pilot_amount'); end if;
  update public.payment_settings set live_paused = coalesce(p_paused, true), live_max_deposit_cents = p_max_cents, pilot_total_cents = p_total_cents, live_carrier = coalesce(p_carrier, false), updated_at = now() where id and pilot;
  if not found then perform private.fail('request_changed'); end if;
end $$;
revoke all on function public.set_pilot_company(uuid, boolean), public.start_live(uuid, bigint, bigint, boolean, boolean), public.open_to_all(), public.set_pilot_limits(boolean, bigint, bigint, boolean) from public, anon;
grant execute on function public.set_pilot_company(uuid, boolean), public.start_live(uuid, bigint, bigint, boolean, boolean), public.open_to_all(), public.set_pilot_limits(boolean, bigint, bigint, boolean) to authenticated;

CREATE OR REPLACE FUNCTION public.can_publish(p_company uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((select private.money_mode(id) <> 'blocked' from public.companies where id = p_company and (private.is_staff() or id in (select private.my_companies()))), false) $function$;

CREATE OR REPLACE FUNCTION public.accepts_boleto()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((select case private.money_mode(c.id) when 'live' then s.provider = 'asaas' when 'simulation' then s.test_provider = 'asaas-teste' end
    from public.companies c, public.payment_settings s where c.id in (select private.my_companies()) limit 1), false) $function$;

CREATE OR REPLACE FUNCTION public.request_credit(p_amount_cents bigint, p_due_on date, p_method text DEFAULT 'pix'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare mode text; oid uuid; cid uuid; who text; rid uuid; today date := (now() at time zone 'America/Bahia')::date;
begin
  select c.id, coalesce(c.trade_name, c.legal_name) into cid, who from public.companies c where c.id in (select private.my_companies()) and c.status = 'approved' for update of c;
  if cid is null then perform private.fail('company_not_approved'); end if;
  select private.money_mode(id) into mode from public.companies where id = cid;
  if mode = 'blocked' then perform private.fail('partner_missing'); end if;
  if p_amount_cents is null or p_amount_cents not between 100 and 100000000000 then perform private.fail('invalid_amount'); end if;
  if p_due_on is null or p_due_on not between today and today + 30 then perform private.fail('invalid_due'); end if;
  if p_method is null or p_method not in ('pix', 'boleto') or (p_method = 'boleto' and not public.accepts_boleto()) then perform private.fail('invalid_method'); end if;
  if p_method = 'boleto' and p_amount_cents < 500 then perform private.fail('deposit_minimum'); end if;
  if (select count(*) from public.credit_requests where company_id = cid and status in ('open', 'waiting_payment')) >= 5 then perform private.fail('too_many_requests'); end if;
  insert into public.credit_requests (company_id, amount_cents, due_on, method) values (cid, p_amount_cents, p_due_on, p_method) returning id into rid;
  if mode in ('simulation', 'live') then
    insert into public.partner_operations (kind, environment, provider, status, amount_cents, company_id, credit_request_id, attempts)
      values ('deposit', mode, case mode when 'simulation' then 'simulador' else (select provider from public.payment_settings) end, case mode when 'live' then 'pending' else 'processing' end, p_amount_cents, cid, rid, 1) returning id into oid;
    insert into public.partner_attempts (operation_id, outcome) values (oid, 'requested');
    update public.credit_requests set status = 'waiting_payment' where id = rid;
    return rid;
  end if;
  insert into private.email_items (user_id, title, body, path, priority)
    select distinct user_id, 'Pedido de crédito', who || ', R$ ' || replace(to_char(p_amount_cents / 100.0, 'FM999999990.00'), '.', ','), '/admin/financeiro/pedidos', 1 from public.staff_roles where role in ('admin', 'finance');
  return rid;
end $function$;

CREATE OR REPLACE FUNCTION public.wallet(p_company uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare b jsonb;
begin
  b := public.finance_balances('company', p_company);
  return (with t as (select t.kind, t.service_id, sum(e.amount_cents) filter (where e.direction = 'credit') credit, sum(e.amount_cents) filter (where e.direction = 'debit') debit
      from public.ledger_transactions t join public.ledger_entries e on e.transaction_id = t.id join public.ledger_accounts a on a.id = e.account_id where a.company_id = p_company and t.kind in ('deposit', 'company_refund', 'service_confirmed') and not private.is_reversed(t.id) group by t.id)
    select jsonb_build_object('available', coalesce((b ->> 'company_credit')::bigint, 0), 'reserved', coalesce((b ->> 'company_reserved')::bigint, 0), 'refunding', coalesce((b ->> 'company_refunding')::bigint, 0),
      'deposited', coalesce(sum(credit) filter (where kind = 'deposit'), 0), 'refunded', coalesce(sum(debit) filter (where kind = 'company_refund'), 0),
      'used', coalesce(sum(debit) filter (where kind = 'service_confirmed' and s.status = 'paid'), 0), 'paying', coalesce(sum(debit) filter (where kind = 'service_confirmed' and s.status <> 'paid'), 0),
      'test', (select is_test from public.companies where id = p_company), 'mode', (select private.money_mode(id) from public.companies where id = p_company))
    from t left join public.services s on s.id = t.service_id);
end $function$;

CREATE OR REPLACE FUNCTION private.guard_live_deposit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.payment_settings;
begin
  select * into s from public.payment_settings for update;
  if s.provider is distinct from 'asaas' or (select is_test from public.companies where id = new.company_id) then return new; end if;
  if s.live_paused then perform private.fail('live_paused'); end if;
  if new.amount_cents < 500 then perform private.fail('deposit_minimum'); end if;
  if new.amount_cents > s.live_max_deposit_cents then perform private.fail('deposit_limit'); end if;
  if s.pilot and new.amount_cents + (select coalesce(sum(r.amount_cents), 0) from public.credit_requests r join public.companies c on c.id = r.company_id
    where not c.is_test and r.status <> 'cancelled' and r.created_at >= s.pilot_since) > s.pilot_total_cents then perform private.fail('pilot_limit'); end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.activate_live_partner(p_partner_ok boolean, p_lawyer_ok boolean, p_accountant_ok boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.require_admin();
  if not coalesce(p_partner_ok and p_lawyer_ok and p_accountant_ok, false) then perform private.fail('live_unconfirmed'); end if;
  if not private.published('company') or not private.published('professional') then perform private.fail('missing_terms'); end if;
  if not exists (select 1 from vault.decrypted_secrets where name = 'partner_webhook_key') then perform private.fail('partner_missing'); end if;
  update public.payment_settings set provider = 'asaas', partner_name = 'Asaas', manual_enabled = false, live_paused = false, pilot = false, live_since = coalesce(live_since, now()), updated_at = now() where id and (provider is null or pilot);
  if not found then perform private.fail('request_changed'); end if;
end $function$;

CREATE OR REPLACE FUNCTION public.set_live_limits(p_paused boolean, p_max_cents bigint, p_carrier boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.require_admin();
  if p_max_cents is null or p_max_cents not between 500 and 100000000 then perform private.fail('invalid_amount'); end if;
  update public.payment_settings set live_paused = coalesce(p_paused, true), live_max_deposit_cents = p_max_cents, live_carrier = coalesce(p_carrier, false), updated_at = now() where id and provider = 'asaas';
  if not found then perform private.fail('partner_missing'); end if;
end $function$;
