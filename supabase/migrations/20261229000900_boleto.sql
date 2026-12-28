-- A empresa escolhe como depositar: Pix ou boleto. O boleto só existe com o Asaas ligado.
alter table public.credit_requests add column method text not null default 'pix' check (method in ('pix', 'boleto'));
alter table public.partner_operations add column slip_code text, add column slip_url text check (slip_url ~ '^https://([a-z0-9-]+\.)*asaas\.com/' and length(slip_url) <= 300);

create function public.accepts_boleto() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select case private.money_mode(c.is_test) when 'live' then s.provider = 'asaas' when 'simulation' then s.test_provider = 'asaas-teste' end
    from public.companies c, public.payment_settings s where c.id in (select private.my_companies()) limit 1), false) $$;
revoke all on function public.accepts_boleto() from public, anon;
grant execute on function public.accepts_boleto() to authenticated;

drop function public.request_credit(bigint, date);
CREATE OR REPLACE FUNCTION public.request_credit(p_amount_cents bigint, p_due_on date, p_method text default 'pix')
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare mode text; oid uuid; cid uuid; who text; rid uuid; today date := (now() at time zone 'America/Bahia')::date;
begin
  select c.id, coalesce(c.trade_name, c.legal_name) into cid, who from public.companies c where c.id in (select private.my_companies()) and c.status = 'approved' for update of c;
  if cid is null then perform private.fail('company_not_approved'); end if;
  select private.money_mode(is_test) into mode from public.companies where id = cid;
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
revoke all on function public.request_credit(bigint, date, text) from public, anon;
grant execute on function public.request_credit(bigint, date, text) to authenticated;

CREATE OR REPLACE FUNCTION public.claim_partner_operations(p_body text, p_signature text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare b jsonb := private.partner_body(p_body, p_signature); prov text := b ->> 'provider'; stopped boolean; r jsonb; list uuid[]; again uuid[];
begin
  select prov = 'asaas' and (live_paused or provider is distinct from 'asaas') into stopped from public.payment_settings;
  if not stopped then
    with picked as (select id, sending_at from public.partner_operations where provider = prov and status = 'pending' and (sending_at is null or sending_at < now() - interval '2 minutes') order by created_at limit 10 for update skip locked),
    taken as (update public.partner_operations o set sending_at = now() from picked where o.id = picked.id returning o.id, picked.sending_at is not null as seen)
    select array_agg(id), array_agg(id) filter (where seen) into list, again from taken;
  end if;
  -- Abrir uma chave Pix fica na auditoria, mesmo quando é o sistema que abre.
  if prov = 'asaas' then
    insert into public.audit_log (actor_id, action, table_name, record_id)
      select null, 'view', case o.kind when 'payout' then 'payment_accounts' else 'company_accounts' end, coalesce(o.payment_account_id, f.account_id)::text
      from public.partner_operations o left join public.refund_requests f on f.id = o.refund_request_id where o.id = any (list) and o.kind <> 'deposit' and coalesce(o.payment_account_id, f.account_id) is not null;
  end if;
  select jsonb_build_object('send', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'kind', t.kind, 'code', t.code, 'amount_cents', t.amount_cents, 'attempt', t.attempts, 'retry', t.id = any (coalesce(again, '{}')),
      'due_on', (select q.due_on from public.credit_requests q where q.id = t.credit_request_id), 'method', (select q.method from public.credit_requests q where q.id = t.credit_request_id),
      -- Dados verdadeiros só saem para o ambiente real.
      'payer', case when prov = 'asaas' and t.kind = 'deposit' then (select jsonb_build_object('name', c.legal_name, 'cnpj', c.cnpj) from public.companies c where c.id = t.company_id) end,
      'pix', case when prov = 'asaas' and t.kind <> 'deposit' then (select jsonb_build_object('type', d.j ->> 'pix_type', 'key', d.j ->> 'pix_key') from
        (select extensions.pgp_sym_decrypt(coalesce((select a.details_encrypted from public.payment_accounts a where a.id = t.payment_account_id),
          (select a.details_encrypted from public.refund_requests f join public.company_accounts a on a.id = f.account_id where f.id = t.refund_request_id)), private.payment_key())::jsonb as j) d) end))
      from public.partner_operations t where t.id = any (list)), '[]'),
    'check', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'ref', c.partner_ref)) from
      (select id, kind, partner_ref from public.partner_operations where provider = prov and status = 'processing' and partner_ref is not null order by updated_at limit 20) c), '[]'),
    'drop', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'ref', c.partner_ref)) from
      (select id, partner_ref from public.partner_operations where provider = prov and kind = 'deposit' and status = 'cancelled' and partner_ref is not null and dropped_at is null order by updated_at limit 10) c), '[]')) into r;
  return r;
end $function$;

CREATE OR REPLACE FUNCTION public.partner_operation_sent(p_body text, p_signature text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare b jsonb := private.partner_body(p_body, p_signature); o public.partner_operations;
begin
  select * into o from public.partner_operations where id = (b ->> 'operation_id')::uuid and provider = b ->> 'provider' for update;
  if o.id is null or coalesce(length(b ->> 'ref'), 0) not between 1 and 200 then perform private.fail('unknown_operation'); end if;
  if o.status = 'pending' and o.attempts = (b ->> 'attempt')::int then
    update public.partner_operations set status = 'processing', partner_ref = b ->> 'ref', pix_code = left(b ->> 'pix_code', 1000), slip_code = left(b ->> 'slip_code', 100), slip_url = b ->> 'slip_url', updated_at = now() where id = o.id;
  elsif o.status = 'cancelled' and o.partner_ref is null then update public.partner_operations set partner_ref = b ->> 'ref', updated_at = now() where id = o.id;
  end if;
end $function$;

CREATE OR REPLACE FUNCTION private.route_test_operation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p text;
begin
  -- Nova tentativa: volta para a fila, sem a referência da anterior.
  if tg_op = 'UPDATE' then
    if new.provider <> 'simulador' and old.status = 'failed' and new.status in ('pending', 'processing') then
      new.status := 'pending'; new.partner_ref := null; new.pix_code := null; new.slip_code := null; new.slip_url := null; new.sending_at := null;
    end if;
    return new;
  end if;
  if new.environment <> 'simulation' then return new; end if;
  select test_provider into p from public.payment_settings;
  if p is null then return new; end if;
  new.provider := p;
  if new.status = 'processing' then new.status := 'pending'; end if;
  return new;
end $function$;
