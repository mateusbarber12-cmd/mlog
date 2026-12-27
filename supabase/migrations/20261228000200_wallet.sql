-- Carteira pré-paga: reserva na contratação, reembolso pedido pela empresa, contestação, confirmação automática e camada do parceiro financeiro.
-- Nada aqui movimenta dinheiro. Sem parceiro, contas reais ficam bloqueadas. Contas de teste usam um simulador e ficam fora dos totais.

-- Contas de teste e situação do parceiro ----------------------------------
alter table public.companies add column is_test boolean not null default false;
alter table public.professionals add column is_test boolean not null default false;
alter table public.ledger_transactions add column simulated boolean not null default false;
alter table public.ledger_transactions drop constraint ledger_transactions_kind_check;
alter table public.ledger_transactions add constraint ledger_transactions_kind_check check (kind in
  ('deposit', 'company_refund', 'refund_hold', 'refund_return', 'reserve', 'reserve_release', 'cancellation', 'service_confirmed', 'release', 'block', 'unblock', 'payout', 'reversal'));
alter table public.ledger_accounts drop constraint ledger_accounts_check;
alter table public.ledger_accounts add constraint ledger_accounts_check check (case
  when kind in ('company_credit', 'company_reserved', 'company_refunding') then company_id is not null and professional_id is null
  when kind in ('professional_held', 'professional_payable', 'professional_blocked') then professional_id is not null and company_id is null
  else company_id is null and professional_id is null end);
alter table public.commercial_rules add column confirm_hours integer not null default 72 check (confirm_hours between 24 and 720);
alter table public.services add column confirm_by timestamptz, add column confirm_reminded boolean not null default false;
create index on public.services (confirm_by) where status = 'delivered';

-- O limite pós-pago permitia saldo negativo. A coluna fica zerada para não quebrar o histórico.
update public.companies set credit_limit_cents = 0 where credit_limit_cents <> 0;
alter table public.companies add constraint no_postpaid check (credit_limit_cents = 0);
drop function public.set_credit_limit(uuid, bigint);
-- Devolução só por pedido de reembolso, com conta de destino conferida.
drop function public.refund_company(uuid, bigint, date, text, uuid);

create table public.payment_settings (
  id boolean primary key default true check (id),
  partner_name text check (length(trim(partner_name)) between 2 and 80),
  manual_enabled boolean not null default false, -- a equipe registra o que o parceiro já confirmou
  provider text, -- só uma integração validada preenche, por migração
  updated_at timestamptz not null default now(),
  check (not manual_enabled or partner_name is not null)
);
insert into public.payment_settings default values;

-- Tabelas -----------------------------------------------------------------
create table public.company_accounts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies on delete cascade,
  holder_name text not null,
  pix_type text not null,
  masked text not null,
  details_encrypted bytea not null,
  status public.review_status not null default 'pending',
  review_note text,
  active boolean not null default true,
  created_by uuid references public.profiles on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create unique index on public.company_accounts (company_id) where active;
create type public.refund_status as enum ('requested', 'under_review', 'approved', 'processing', 'refunded', 'declined', 'cancelled');
create table public.refund_requests (
  id uuid primary key default gen_random_uuid(),
  code bigint generated always as identity unique,
  company_id uuid not null references public.companies,
  amount_cents bigint not null check (amount_cents >= 100),
  status public.refund_status not null default 'requested',
  account_id uuid references public.company_accounts on delete set null,
  destination text not null, -- titular e chave mascarada, para o histórico
  note text,
  request_key uuid not null unique, -- o mesmo pedido não entra duas vezes
  hold_id uuid references public.ledger_transactions,
  transaction_id uuid references public.ledger_transactions,
  created_by uuid references public.profiles on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index on public.refund_requests (company_id, created_at desc);
create index on public.refund_requests (created_at) where status in ('requested', 'under_review', 'approved', 'processing');
create table public.refund_history (
  id bigint generated always as identity primary key,
  refund_id uuid not null references public.refund_requests,
  status public.refund_status not null,
  note text,
  changed_by uuid default auth.uid(),
  changed_at timestamptz not null default now()
);
create index on public.refund_history (refund_id);
create table public.service_disputes (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services,
  reason text not null check (length(reason) between 5 and 500),
  resolution text check (resolution in ('paid', 'cancelled', 'withdrawn')),
  note text,
  opened_by uuid references public.profiles on delete set null default auth.uid(),
  opened_at timestamptz not null default now(),
  resolved_by uuid references public.profiles on delete set null,
  resolved_at timestamptz,
  check ((resolution is null) = (resolved_at is null))
);
create unique index on public.service_disputes (service_id) where resolved_at is null;
create index on public.service_disputes (service_id);

-- Cada pedido ao parceiro. O id é a chave de idempotência enviada a ele.
create table public.partner_operations (
  id uuid primary key default gen_random_uuid(),
  code bigint generated always as identity unique,
  kind text not null check (kind in ('deposit', 'payout', 'refund')),
  environment text not null check (environment in ('simulation', 'live')),
  provider text not null,
  status text not null check (status in ('pending', 'processing', 'succeeded', 'failed', 'cancelled')),
  amount_cents bigint not null check (amount_cents > 0),
  company_id uuid references public.companies,
  professional_id uuid references public.professionals,
  service_id uuid references public.services,
  credit_request_id uuid unique references public.credit_requests,
  refund_request_id uuid unique references public.refund_requests,
  payment_account_id uuid references public.payment_accounts,
  external_id text,
  attempts integer not null default 0,
  last_error text,
  transaction_id uuid references public.ledger_transactions,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (case kind when 'deposit' then credit_request_id is not null and company_id is not null when 'refund' then refund_request_id is not null and company_id is not null
    else service_id is not null and professional_id is not null end),
  unique (provider, external_id)
);
create unique index one_payout_per_service on public.partner_operations (service_id) where kind = 'payout';
create index on public.partner_operations (company_id);
create index on public.partner_operations (professional_id);
create index on public.partner_operations (status, updated_at);
create table public.partner_attempts (
  id bigint generated always as identity primary key,
  operation_id uuid not null references public.partner_operations,
  outcome text not null,
  detail text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.partner_attempts (operation_id);
create table public.partner_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null check (length(event_id) between 1 and 200),
  operation_id uuid, -- sem chave estrangeira: o parceiro pode citar algo que não existe aqui
  outcome text not null,
  amount_cents bigint,
  external_id text,
  detail text,
  status text not null default 'review' check (status in ('processed', 'ignored', 'review', 'resolved')),
  error text,
  resolution text,
  received_at timestamptz not null default now(),
  unique (provider, event_id)
);
create index on public.partner_events (operation_id);
create index on public.partner_events (received_at) where status = 'review';
create table public.balance_checks (
  id bigint generated always as identity primary key,
  environment text not null check (environment in ('simulation', 'live')),
  internal_cents bigint not null,
  partner_cents bigint not null,
  difference_cents bigint generated always as (partner_cents - internal_cents) stored,
  note text,
  created_by uuid references public.profiles on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['payment_settings', 'company_accounts', 'refund_requests', 'refund_history', 'service_disputes', 'partner_operations', 'partner_attempts', 'partner_events', 'balance_checks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    if t not in ('refund_history', 'partner_attempts') then execute format('create trigger audit after insert or update or delete on public.%I for each row execute function private.audit()', t); end if;
    if t <> 'company_accounts' then execute format('grant select on public.%I to authenticated', t); end if;
  end loop;
  foreach t in array array['refund_history', 'partner_attempts', 'balance_checks'] loop
    execute format('create trigger immutable_rows before update or delete on public.%I for each row execute function private.block_change()', t);
  end loop;
end $$;
grant select (id, company_id, holder_name, pix_type, masked, status, review_note, active, created_at) on public.company_accounts to authenticated;
create policy finance on public.payment_settings for select to authenticated using ((select private.has_role('admin', 'finance')));
create policy finance on public.partner_attempts for select to authenticated using ((select private.has_role('admin', 'finance')));
create policy finance on public.partner_events for select to authenticated using ((select private.has_role('admin', 'finance')));
create policy finance on public.balance_checks for select to authenticated using ((select private.has_role('admin', 'finance')));
create policy finance_or_member on public.company_accounts for select to authenticated using ((select private.has_role('admin', 'finance')) or company_id in (select private.my_companies()));
create policy finance_or_member on public.refund_requests for select to authenticated using ((select private.has_role('admin', 'finance')) or company_id in (select private.my_companies()));
create policy finance_or_member on public.refund_history for select to authenticated using (refund_id in (select id from public.refund_requests));
create policy finance_or_member on public.partner_operations for select to authenticated using ((select private.has_role('admin', 'finance')) or company_id in (select private.my_companies()));
create policy parties on public.service_disputes for select to authenticated using (service_id in (select id from public.services));

-- Apoio -------------------------------------------------------------------
create function private.money_mode(p_test boolean) returns text language sql stable security definer set search_path = '' as $$
  select case when p_test then 'simulation' when provider is not null then 'live' when manual_enabled then 'manual' else 'blocked' end from public.payment_settings $$;
create function private.require_manual(p_test boolean) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_test then perform private.fail('test_account'); end if;
  if private.money_mode(false) <> 'manual' then perform private.fail('partner_missing'); end if;
end $$;
create function private.notify_staff(p_title text, p_body text, p_path text, variadic p_roles public.staff_role[]) returns void language sql security definer set search_path = '' as $$
  insert into private.email_items (user_id, title, body, path, priority) select distinct user_id, p_title, p_body, p_path, 1 from public.staff_roles where role = any (p_roles) $$;
create function private.is_reserved(sid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) filter (where kind = 'reserve') > count(*) filter (where kind = 'reserve_release') and not coalesce(bool_or(kind in ('service_confirmed', 'cancellation')), false)
  from public.ledger_transactions where service_id = sid $$;

-- Preço congelado na publicação. O dinheiro só é reservado na contratação.
create function private.price_service(sid uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s public.services; q jsonb; r public.commercial_rules;
begin
  select * into strict s from public.services where id = sid for update;
  -- O serviço já está gravado, então o volume do mês já o inclui.
  q := private.quote(s.modality_id, s.unit_price_cents, s.units, s.company_id, s.vehicle_type_id, s.origin_region_id, private.month_units(s.company_id));
  if (q ->> 'below_minimum')::boolean then perform private.fail('below_minimum'); end if;
  select * into strict r from public.commercial_rules where company_id = s.company_id or company_id is null order by company_id nulls last limit 1;
  insert into public.service_financials (service_id, contracted_cents, fee_cents, professional_cents, total_cents, rule_snapshot)
  values (sid, (q ->> 'contracted_cents')::bigint, (q ->> 'fee_cents')::bigint, (q ->> 'professional_cents')::bigint, (q ->> 'total_cents')::bigint, jsonb_build_object('fee', q -> 'fee_rule', 'commercial', to_jsonb(r)));
end $$;
create or replace function private.reserve_service(sid uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare s public.services; f public.service_financials;
begin
  select * into strict s from public.services where id = sid for update;
  if private.is_reserved(sid) or exists (select 1 from public.ledger_transactions where service_id = sid and kind in ('service_confirmed', 'cancellation')) then perform private.fail('invalid_stage'); end if;
  if not exists (select 1 from public.service_financials where service_id = sid) then perform private.price_service(sid); end if;
  select * into strict f from public.service_financials where service_id = sid;
  return private.post('reserve', 'Reserva do serviço ' || s.code, jsonb_build_array(
    jsonb_build_array(private.account('company_credit', s.company_id), 'debit', f.total_cents),
    jsonb_build_array(private.account('company_reserved', s.company_id), 'credit', f.total_cents)), sid);
end $$;
create function private.hold_for_hire(sid uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_reserved(sid) then perform private.reserve_service(sid); end if;
exception when raise_exception then
  if sqlerrm = 'insufficient_balance' then perform private.fail('wallet_low'); end if;
  raise;
end $$;
create function private.release_hold(sid uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s public.services; f public.service_financials;
begin
  if not private.is_reserved(sid) then return; end if;
  select * into strict s from public.services where id = sid;
  select * into strict f from public.service_financials where service_id = sid;
  perform private.post('reserve_release', 'Reserva do serviço ' || s.code || ' liberada', jsonb_build_array(
    jsonb_build_array(private.account('company_reserved', s.company_id), 'debit', f.total_cents),
    jsonb_build_array(private.account('company_credit', s.company_id), 'credit', f.total_cents)), sid);
end $$;

-- Lançamentos de entrada e saída, usados pelo registro manual e pelos eventos do parceiro.
create function private.post_deposit(p_company uuid, p_amount bigint, p_paid_on date, p_reference text, p_key uuid, p_method text) returns uuid language plpgsql security definer set search_path = '' as $$
declare tid uuid;
begin
  tid := private.post('deposit', 'Depósito ' || coalesce(nullif(trim(p_reference), ''), 'sem referência'), jsonb_build_array(
    jsonb_build_array(private.account('mlog_bank'), 'debit', p_amount), jsonb_build_array(private.account('company_credit', p_company), 'credit', p_amount)), null, p_key);
  insert into public.payments (transaction_id, method, paid_on, reference) values (tid, p_method, p_paid_on, p_reference);
  return tid;
end $$;
create function private.set_refund(rid uuid, st public.refund_status, p_note text default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.refund_requests set status = st, note = coalesce(nullif(trim(p_note), ''), note), finished_at = case when st in ('refunded', 'declined', 'cancelled') then now() end where id = rid;
  insert into public.refund_history (refund_id, status, note) values (rid, st, nullif(trim(p_note), ''));
end $$;
create function private.post_refund(rid uuid, p_paid_on date, p_reference text, p_method text) returns uuid language plpgsql security definer set search_path = '' as $$
declare r public.refund_requests; tid uuid;
begin
  select * into strict r from public.refund_requests where id = rid for update;
  tid := private.post('company_refund', 'Reembolso nº ' || r.code || ' pago', jsonb_build_array(
    jsonb_build_array(private.account('company_refunding', r.company_id), 'debit', r.amount_cents), jsonb_build_array(private.account('mlog_bank'), 'credit', r.amount_cents)));
  insert into public.payments (transaction_id, method, paid_on, reference) values (tid, p_method, p_paid_on, p_reference);
  update public.refund_requests set transaction_id = tid where id = rid;
  perform private.set_refund(rid, 'refunded');
  perform private.notify_company(r.company_id, null, 'Reembolso nº ' || r.code || ' concluído', 'O valor saiu da sua carteira para a conta cadastrada.');
  return tid;
end $$;

-- Pedidos ao parceiro ------------------------------------------------------
create function private.start_payout(sid uuid) returns void language plpgsql security definer set search_path = '' as $$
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
  why := case when acc is null then 'O profissional não tem conta para receber.' when free < cents then 'Há valor bloqueado no saldo do profissional.' end;
  insert into public.partner_operations (kind, environment, provider, status, amount_cents, professional_id, service_id, payment_account_id, attempts, last_error)
    values ('payout', mode, case mode when 'simulation' then 'simulador' else (select provider from public.payment_settings) end, case when why is not null then 'failed' when mode = 'live' then 'pending' else 'processing' end, cents, s.professional_id, sid, acc, case when why is null then 1 else 0 end, why) returning id into oid;
  insert into public.partner_attempts (operation_id, outcome, detail) values (oid, case when why is null then 'requested' else 'failed' end, why);
end $$;
-- Libera o valor e pede o pagamento.
create function private.release_and_pay(sid uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s public.services;
begin
  perform private.release_service(sid);
  select * into strict s from public.services where id = sid;
  perform private.notify_professional(s.professional_id, sid, 'Valor do serviço ' || s.code || ' liberado', 'O pagamento é o próximo passo.');
  perform private.start_payout(sid);
end $$;
-- Depois da confirmação: segue sozinho quando não falta nota nem prazo.
create function private.after_confirm(sid uuid) returns void language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  select rule_snapshot -> 'commercial' into r from public.service_financials where service_id = sid;
  if not (r ->> 'requires_invoice')::boolean and (r ->> 'release_days')::int = 0 then perform private.release_and_pay(sid); end if;
end $$;

create function private.settle_event(eid uuid, p_accept boolean) returns text language plpgsql security definer set search_path = '' as $$
declare e public.partner_events; o public.partner_operations; r public.credit_requests; s public.services; tid uuid; today date := (now() at time zone 'America/Bahia')::date;
begin
  select * into strict e from public.partner_events where id = eid for update;
  select * into o from public.partner_operations where id = e.operation_id for update;
  if o.id is null or o.provider <> e.provider then perform private.fail('unknown_operation'); end if;
  if e.outcome = 'succeeded' then
    if o.status = 'succeeded' then
      if o.external_id is not distinct from e.external_id then return 'ignored'; end if;
      perform private.fail('already_settled');
    end if;
    if o.status = 'cancelled' and not (p_accept and o.kind = 'deposit') then perform private.fail('operation_cancelled'); end if;
    if e.amount_cents is null or e.amount_cents <= 0 or (e.amount_cents <> o.amount_cents and not (p_accept and o.kind = 'deposit')) then perform private.fail('amount_mismatch'); end if;
    if o.kind = 'deposit' then
      select * into strict r from public.credit_requests where id = o.credit_request_id for update;
      tid := private.post_deposit(o.company_id, e.amount_cents, today, e.external_id, r.id, o.provider);
      update public.credit_requests set status = 'paid', transaction_id = tid where id = r.id;
      perform private.notify_company(o.company_id, null, 'Crédito liberado', 'O depósito do pedido nº ' || r.code || ' foi confirmado e já está no seu saldo.');
    elsif o.kind = 'refund' then tid := private.post_refund(o.refund_request_id, today, e.external_id, o.provider);
    else
      select * into strict s from public.services where id = o.service_id for update;
      tid := private.post('payout', 'Pagamento, serviço ' || s.code, jsonb_build_array(
        jsonb_build_array(private.account('professional_payable', null, o.professional_id), 'debit', o.amount_cents), jsonb_build_array(private.account('mlog_bank'), 'credit', o.amount_cents)));
      insert into public.payments (transaction_id, method, paid_on, reference, payment_account_id) values (tid, o.provider, today, e.external_id, o.payment_account_id);
      insert into public.payout_services (transaction_id, service_id) values (tid, s.id);
      if s.status = 'awaiting_payment' then perform private.move_service(s.id, 'paid'); end if;
      perform private.notify_professional(o.professional_id, s.id, 'Pagamento do serviço ' || s.code || ' concluído', 'Veja o valor no seu extrato.');
    end if;
    update public.partner_operations set status = 'succeeded', external_id = e.external_id, transaction_id = tid, last_error = null, updated_at = now() where id = o.id;
  elsif e.outcome = 'failed' then
    if o.status = 'succeeded' then perform private.fail('late_failure'); end if;
    if o.status not in ('pending', 'processing') then return 'ignored'; end if;
    update public.partner_operations set status = 'failed', last_error = coalesce(e.detail, 'O parceiro recusou a operação.'), updated_at = now() where id = o.id;
    if o.kind = 'deposit' then update public.credit_requests set status = 'cancelled', cancel_reason = 'O pagamento não foi concluído.' where id = o.credit_request_id and status in ('open', 'waiting_payment'); end if;
  elsif e.outcome = 'returned' then
    -- Pix devolvido pelo banco de destino: desfaz o lançamento e deixa a operação pronta para nova tentativa.
    if o.status <> 'succeeded' or o.kind = 'deposit' then perform private.fail('late_failure'); end if;
    if e.amount_cents is distinct from o.amount_cents then perform private.fail('amount_mismatch'); end if;
    perform private.post('reversal', 'Valor devolvido pelo banco de destino', (select jsonb_agg(jsonb_build_array(account_id, case direction when 'debit' then 'credit' else 'debit' end, amount_cents)) from public.ledger_entries where transaction_id = o.transaction_id), null, null, o.transaction_id);
    if o.kind = 'refund' then perform private.set_refund(o.refund_request_id, 'processing', 'Valor devolvido pelo banco de destino.');
    elsif exists (select 1 from public.services where id = o.service_id and status = 'paid') then perform private.move_service(o.service_id, 'awaiting_payment', 'Valor devolvido pelo banco de destino'); end if;
    update public.partner_operations set status = 'failed', external_id = null, last_error = 'Valor devolvido pelo banco de destino.', updated_at = now() where id = o.id;
  else perform private.fail('unknown_outcome'); end if;
  insert into public.partner_attempts (operation_id, outcome, detail) values (o.id, e.outcome, e.detail);
  return 'processed';
end $$;
-- Porta única dos eventos. O repetido não faz nada; o que não puder ser aplicado fica guardado para revisão.
create function private.apply_event(p_provider text, p_event text, p_operation uuid, p_outcome text, p_amount bigint, p_external text, p_detail text) returns text language plpgsql security definer set search_path = '' as $$
declare eid uuid; st text; why text;
begin
  insert into public.partner_events (provider, event_id, operation_id, outcome, amount_cents, external_id, detail)
    values (p_provider, p_event, p_operation, coalesce(p_outcome, ''), p_amount, left(p_external, 200), left(p_detail, 500)) on conflict (provider, event_id) do nothing returning id into eid;
  if eid is null then return 'duplicate'; end if;
  begin
    st := private.settle_event(eid, false);
  exception when others then st := 'review'; why := left(sqlerrm, 300);
  end;
  update public.partner_events set status = st, error = why where id = eid;
  if st = 'review' then perform private.notify_staff('Divergência no parceiro financeiro', 'Um aviso do parceiro não pôde ser aplicado. Confira em Parceiro.', '/admin/financeiro/parceiro', 'admin', 'finance'); end if;
  return st;
end $$;
-- Entrada do webhook: a rota do site confere a assinatura do parceiro e assina o evento com a chave guardada no Vault.
create function public.receive_partner_event(p_body text, p_signature text) returns text language plpgsql security definer set search_path = '' as $$
declare k text; b jsonb;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'partner_webhook_key';
  if k is null then perform private.fail('partner_missing'); end if;
  if length(p_body) > 10000 or extensions.digest(encode(extensions.hmac(p_body, k, 'sha256'), 'hex'), 'sha256') is distinct from extensions.digest(lower(p_signature), 'sha256') then raise exception 'forbidden' using errcode = '42501'; end if;
  b := p_body::jsonb;
  if (b ->> 'sent_at')::timestamptz is null or abs(extract(epoch from now() - (b ->> 'sent_at')::timestamptz)) > 600 then raise exception 'forbidden' using errcode = '42501'; end if;
  return private.apply_event(b ->> 'provider', b ->> 'event_id', (b ->> 'operation_id')::uuid, b ->> 'outcome', (b ->> 'amount_cents')::bigint, b ->> 'external_id', b ->> 'detail');
end $$;
-- Simulador: usa a mesma porta de eventos e só aceita operação de conta de teste.
create function public.simulate_partner(p_operation uuid, p_outcome text, p_amount_cents bigint default null) returns text language plpgsql security definer set search_path = '' as $$
declare o public.partner_operations;
begin
  select * into o from public.partner_operations where id = p_operation;
  if o.id is null or not coalesce(private.has_role('admin', 'finance') or (o.kind = 'deposit' and o.company_id in (select private.my_companies())), false) then raise exception 'forbidden' using errcode = '42501'; end if;
  if o.environment <> 'simulation' or p_outcome not in ('succeeded', 'failed', 'returned') then perform private.fail('invalid_stage'); end if;
  if not private.has_role('admin', 'finance') then p_amount_cents := null; if o.status <> 'processing' or p_outcome <> 'succeeded' then perform private.fail('request_changed'); end if; end if;
  return private.apply_event(o.provider, 'sim-' || gen_random_uuid(), o.id, p_outcome, coalesce(p_amount_cents, o.amount_cents), 'SIMULADO-' || o.code || '-' || o.attempts, case when p_outcome <> 'succeeded' then 'Falha simulada.' end);
end $$;
create function public.retry_operation(p_operation uuid) returns void language plpgsql security definer set search_path = '' as $$
declare o public.partner_operations; acc uuid; free bigint;
begin
  perform private.require_finance();
  select * into o from public.partner_operations where id = p_operation for update;
  if o.id is null or o.status <> 'failed' or o.kind = 'deposit' then perform private.fail('request_changed'); end if;
  if o.kind = 'payout' then
    perform 1 from public.professionals where id = o.professional_id for update;
    select id into acc from public.payment_accounts where professional_id = o.professional_id and active;
    if acc is null then perform private.fail('missing_account'); end if;
    free := private.balance(private.account('professional_payable', null, o.professional_id)) - coalesce((select sum(amount_cents) from public.partner_operations where kind = 'payout' and professional_id = o.professional_id and status in ('pending', 'processing')), 0);
    if free < o.amount_cents then perform private.fail('insufficient_balance'); end if;
  end if;
  update public.partner_operations set status = case environment when 'live' then 'pending' else 'processing' end, attempts = attempts + 1, payment_account_id = acc, last_error = null, updated_at = now() where id = o.id;
  insert into public.partner_attempts (operation_id, outcome) values (o.id, 'requested');
end $$;
create function public.review_partner_event(p_event uuid, p_accept boolean, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare e public.partner_events; st text;
begin
  perform private.require_finance();
  perform private.require_note(p_note);
  select * into e from public.partner_events where id = p_event for update;
  if e.id is null or e.status <> 'review' then perform private.fail('request_changed'); end if;
  if p_accept then st := private.settle_event(e.id, true); end if;
  update public.partner_events set status = 'resolved', resolution = case when p_accept then 'Aplicado: ' else 'Encerrado sem lançamento: ' end || trim(p_note) where id = e.id;
end $$;

-- Conta de destino e reembolso ----------------------------------------------
create function public.save_company_account(p_pix_type text, p_pix_key text) returns void language plpgsql security definer set search_path = '' as $$
declare c public.companies;
begin
  select * into c from public.companies where id in (select private.my_companies()) for update;
  if c.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if exists (select 1 from public.refund_requests where company_id = c.id and status in ('requested', 'under_review', 'approved', 'processing')) then perform private.fail('refund_open'); end if;
  if not coalesce(case p_pix_type when 'cnpj' then p_pix_key = c.cnpj when 'phone' then p_pix_key ~ '^[0-9]{10,11}$' when 'email' then p_pix_key ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    when 'random' then p_pix_key ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' end, false) or length(p_pix_key) > 120 then perform private.fail(case p_pix_type when 'cnpj' then 'pix_other_cnpj' else 'invalid_pix' end); end if;
  update public.company_accounts set active = false where company_id = c.id and active;
  insert into public.company_accounts (company_id, holder_name, pix_type, masked, details_encrypted)
    values (c.id, c.legal_name, p_pix_type, '•••• ' || right(p_pix_key, 4), extensions.pgp_sym_encrypt(jsonb_build_object('document', c.cnpj, 'pix_type', p_pix_type, 'pix_key', p_pix_key)::text, private.payment_key()));
end $$;
create function public.reveal_company_account(p_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a public.company_accounts;
begin
  if not coalesce(private.has_role('finance'), false) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into a from public.company_accounts where id = p_id;
  if a.id is null then return null; end if;
  insert into public.audit_log (actor_id, action, table_name, record_id) values (auth.uid(), 'view', 'company_accounts', a.id::text);
  return extensions.pgp_sym_decrypt(a.details_encrypted, private.payment_key())::jsonb || jsonb_build_object('holder_name', a.holder_name);
end $$;
create function public.review_company_account(p_id uuid, p_approve boolean, p_note text default null) returns void language plpgsql security definer set search_path = '' as $$
declare a public.company_accounts;
begin
  perform private.require_finance();
  if not p_approve then perform private.require_note(p_note); end if;
  update public.company_accounts set status = case when p_approve then 'approved' else 'rejected' end::public.review_status, review_note = nullif(trim(p_note), '') where id = p_id and active and status = 'pending' returning * into a;
  if a.id is null then perform private.fail('request_changed'); end if;
  if not p_approve then perform private.notify_company(a.company_id, null, 'Reembolso: conta de destino recusada', trim(p_note)); end if;
end $$;
create function public.request_refund(p_amount_cents bigint, p_key uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare c public.companies; a public.company_accounts; r public.refund_requests; tid uuid;
begin
  select * into c from public.companies where id in (select private.my_companies()) and status <> 'pending' for update;
  if c.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_amount_cents is null or p_amount_cents < 100 then perform private.fail('invalid_amount'); end if;
  select * into a from public.company_accounts where company_id = c.id and active and status <> 'rejected';
  if a.id is null then perform private.fail('missing_destination_account'); end if;
  insert into public.refund_requests (company_id, amount_cents, account_id, destination, request_key) values (c.id, p_amount_cents, a.id, a.holder_name || ', Pix ' || a.masked, p_key) returning * into r;
  begin
    tid := private.post('refund_hold', 'Pedido de reembolso nº ' || r.code, jsonb_build_array(
      jsonb_build_array(private.account('company_credit', c.id), 'debit', p_amount_cents), jsonb_build_array(private.account('company_refunding', c.id), 'credit', p_amount_cents)));
  exception when raise_exception then if sqlerrm = 'insufficient_balance' then perform private.fail('refund_over_balance'); end if; raise;
  end;
  update public.refund_requests set hold_id = tid where id = r.id;
  insert into public.refund_history (refund_id, status) values (r.id, 'requested');
  perform private.notify_staff('Pedido de reembolso', coalesce(c.trade_name, c.legal_name) || ', pedido nº ' || r.code, '/admin/financeiro/reembolsos', 'admin', 'finance');
  return r.id;
end $$;
create function private.return_refund(rid uuid, st public.refund_status, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare r public.refund_requests;
begin
  select * into strict r from public.refund_requests where id = rid;
  perform private.post('refund_return', 'Pedido de reembolso nº ' || r.code || case st when 'declined' then ' recusado' else ' cancelado' end, jsonb_build_array(
    jsonb_build_array(private.account('company_refunding', r.company_id), 'debit', r.amount_cents), jsonb_build_array(private.account('company_credit', r.company_id), 'credit', r.amount_cents)));
  perform private.set_refund(rid, st, p_note);
end $$;
create function public.cancel_refund(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare r public.refund_requests;
begin
  select * into r from public.refund_requests where id = p_id and company_id in (select private.my_companies()) for update;
  if r.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if r.status not in ('requested', 'under_review') then perform private.fail('request_changed'); end if;
  perform private.return_refund(r.id, 'cancelled', null);
end $$;
create function public.review_refund(p_id uuid, p_action text, p_note text default null) returns void language plpgsql security definer set search_path = '' as $$
declare r public.refund_requests; mode text; oid uuid;
begin
  perform private.require_finance();
  select * into r from public.refund_requests where id = p_id for update;
  if r.id is null or not (case p_action when 'review' then r.status = 'requested' when 'approve' then r.status in ('requested', 'under_review') when 'process' then r.status = 'approved'
    when 'decline' then r.status in ('requested', 'under_review', 'approved') else false end) then perform private.fail('request_changed'); end if;
  if p_action = 'decline' then
    perform private.require_note(p_note);
    perform private.return_refund(r.id, 'declined', p_note);
    perform private.notify_company(r.company_id, null, 'Reembolso nº ' || r.code || ' recusado', trim(p_note));
  elsif p_action = 'review' then perform private.set_refund(r.id, 'under_review', p_note);
  elsif p_action = 'approve' then
    if not exists (select 1 from public.company_accounts where id = r.account_id and status = 'approved') then perform private.fail('account_not_checked'); end if;
    perform private.set_refund(r.id, 'approved', p_note);
    perform private.notify_company(r.company_id, null, 'Reembolso nº ' || r.code || ' aprovado', 'Acompanhe em Minha Carteira.');
  else
    select private.money_mode(is_test) into mode from public.companies where id = r.company_id;
    if mode = 'blocked' then perform private.fail('partner_missing'); end if;
    perform private.set_refund(r.id, 'processing', p_note);
    if mode in ('simulation', 'live') then
      insert into public.partner_operations (kind, environment, provider, status, amount_cents, company_id, refund_request_id, attempts)
        values ('refund', mode, case mode when 'simulation' then 'simulador' else (select provider from public.payment_settings) end, case mode when 'live' then 'pending' else 'processing' end, r.amount_cents, r.company_id, r.id, 1) returning id into oid;
      insert into public.partner_attempts (operation_id, outcome) values (oid, 'requested');
    end if;
  end if;
end $$;
-- Registro manual: só quando o parceiro já devolveu o dinheiro.
create function public.settle_refund(p_id uuid, p_paid_on date, p_reference text) returns void language plpgsql security definer set search_path = '' as $$
declare r public.refund_requests;
begin
  perform private.require_finance();
  perform private.check_paid_on(p_paid_on);
  select * into r from public.refund_requests where id = p_id for update;
  if r.id is null or r.status <> 'processing' or exists (select 1 from public.partner_operations where refund_request_id = r.id) then perform private.fail('request_changed'); end if;
  perform private.require_manual((select is_test from public.companies where id = r.company_id));
  if length(trim(coalesce(p_reference, ''))) not between 3 and 120 then perform private.fail('missing_reference'); end if;
  perform private.post_refund(r.id, p_paid_on, trim(p_reference), 'manual');
end $$;

-- Contestação e prazo -------------------------------------------------------
create function public.open_dispute(p_service uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare s public.services := private.service_for(p_service, 'company');
begin
  perform private.require_status(s, 'delivered');
  perform private.require_note(p_reason);
  if exists (select 1 from public.service_disputes where service_id = s.id and resolved_at is null) then perform private.fail('open_dispute'); end if;
  insert into public.service_disputes (service_id, reason) values (s.id, trim(p_reason));
  perform private.notify_professional(s.professional_id, s.id, 'Serviço ' || s.code || ' em contestação', p_reason);
  perform private.notify_staff('Serviço ' || s.code || ' em contestação', trim(p_reason), '/admin/servicos/' || s.id, 'admin', 'operations');
end $$;
create function public.resolve_dispute(p_service uuid, p_outcome text, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare s public.services;
begin
  if not coalesce(private.is_ops(), false) then raise exception 'forbidden' using errcode = '42501'; end if;
  perform private.require_note(p_note);
  select * into s from public.services where id = p_service for update;
  if p_outcome not in ('paid', 'cancelled') or not exists (select 1 from public.service_disputes where service_id = s.id and resolved_at is null) then perform private.fail('request_changed'); end if;
  perform private.require_status(s, 'delivered');
  update public.service_disputes set resolution = p_outcome, note = trim(p_note), resolved_by = auth.uid(), resolved_at = now() where service_id = s.id and resolved_at is null;
  if p_outcome = 'cancelled' then perform public.cancel_service(s.id, p_note);
  else
    perform private.confirm_service(s.id);
    perform private.move_service(s.id, 'awaiting_payment', 'Contestação resolvida: ' || trim(p_note));
    perform private.notify_company(s.company_id, s.id, 'Contestação do serviço ' || s.code || ' resolvida', p_note);
    perform private.notify_professional(s.professional_id, s.id, 'Contestação do serviço ' || s.code || ' resolvida', 'O serviço foi confirmado.');
    perform private.after_confirm(s.id);
  end if;
end $$;
-- Roda a cada 10 minutos: lembra, confirma no fim do prazo e libera o que já pode. Um erro não impede os outros.
create function private.wallet_tick() returns integer language plpgsql security definer set search_path = '' as $$
declare s public.services; n integer := 0;
begin
  for s in select * from public.services where status = 'delivered' and not confirm_reminded and confirm_by < now() + interval '24 hours'
      and not exists (select 1 from public.service_disputes d where d.service_id = services.id and d.resolved_at is null) for update skip locked loop
    update public.services set confirm_reminded = true where id = s.id;
    perform private.notify_company(s.company_id, s.id, 'Confirme o serviço ' || s.code, 'Sem resposta, ele será confirmado em ' || to_char(greatest(s.confirm_by, now() + interval '12 hours') at time zone 'America/Bahia', 'DD/MM "às" HH24:MI') || '. Se algo deu errado, conteste antes.');
    -- Se o sistema ficou parado, a empresa ainda tem 12 horas depois do aviso.
    if s.confirm_by < now() + interval '12 hours' then update public.services set confirm_by = now() + interval '12 hours' where id = s.id; end if;
  end loop;
  for s in select * from public.services where status = 'delivered' and confirm_reminded and confirm_by <= now() and exists (select 1 from public.service_proofs p where p.service_id = services.id)
      and not exists (select 1 from public.service_disputes d where d.service_id = services.id and d.resolved_at is null) for update skip locked loop
    begin
      perform private.confirm_service(s.id);
      perform private.move_service(s.id, 'awaiting_payment', 'Confirmação automática: a empresa não respondeu no prazo');
      perform private.notify_company(s.company_id, s.id, 'Serviço ' || s.code || ' confirmado pelo prazo', 'Não houve confirmação nem contestação.');
      perform private.notify_professional(s.professional_id, s.id, 'Serviço ' || s.code || ' confirmado', 'Informe a nota fiscal, se for exigida, para liberar o valor.');
      perform private.after_confirm(s.id);
      n := n + 1;
    exception when others then raise warning 'carteira, serviço %: %', s.code, sqlerrm;
    end;
  end loop;
  for s in select v.* from public.services v join public.service_financials f on f.service_id = v.id where v.status = 'awaiting_payment' and not (f.rule_snapshot #>> '{commercial,requires_invoice}')::boolean
      and exists (select 1 from public.ledger_transactions t where t.service_id = v.id and t.kind = 'service_confirmed' and now() >= t.created_at + make_interval(days => (f.rule_snapshot #>> '{commercial,release_days}')::int))
      and not exists (select 1 from public.ledger_transactions t where t.service_id = v.id and t.kind = 'release') for update of v skip locked loop
    begin perform private.release_and_pay(s.id); n := n + 1;
    exception when others then raise warning 'carteira, serviço %: %', s.code, sqlerrm;
    end;
  end loop;
  return n;
end $$;

-- Configuração ---------------------------------------------------------------
create function public.set_payment_settings(p_partner text, p_manual boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_manual and length(trim(coalesce(p_partner, ''))) not between 2 and 80 then perform private.fail('missing_partner'); end if;
  update public.payment_settings set partner_name = nullif(trim(p_partner), ''), manual_enabled = coalesce(p_manual, false), updated_at = now();
end $$;
create function public.set_test_account(p_company uuid, p_professional uuid, p_test boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if (p_company is null) = (p_professional is null) then perform private.fail('not_found'); end if;
  perform 1 from public.companies where id = p_company for update;
  perform 1 from public.professionals where id = p_professional for update;
  if exists (select 1 from public.services where (company_id = p_company or professional_id = p_professional) and status not in ('available', 'negotiating', 'paid', 'cancelled'))
    or exists (select 1 from public.ledger_accounts a where (a.company_id = p_company or a.professional_id = p_professional) and private.balance(a.id) <> 0)
    or exists (select 1 from public.credit_requests where company_id = p_company and status in ('open', 'waiting_payment')) then perform private.fail('account_in_use'); end if;
  -- Histórico real e simulado não se misturam na mesma conta.
  if exists (select 1 from public.ledger_transactions t join public.ledger_entries e on e.transaction_id = t.id join public.ledger_accounts a on a.id = e.account_id
    where (a.company_id = p_company or a.professional_id = p_professional) and t.simulated <> p_test and t.kind in ('deposit', 'company_refund', 'payout', 'service_confirmed', 'refund_hold')) then perform private.fail('account_history'); end if;
  update public.companies set is_test = p_test where id = p_company;
  update public.professionals set is_test = p_test where id = p_professional;
end $$;
create function public.record_balance_check(p_simulated boolean, p_partner_cents bigint, p_note text) returns bigint language plpgsql security definer set search_path = '' as $$
declare inside bigint; diff bigint;
begin
  perform private.require_finance();
  if p_partner_cents is null then perform private.fail('invalid_amount'); end if;
  select coalesce(sum(case e.direction when 'debit' then e.amount_cents else -e.amount_cents end), 0) into inside from public.ledger_entries e join public.ledger_accounts a on a.id = e.account_id and a.kind = 'mlog_bank' join public.ledger_transactions t on t.id = e.transaction_id where t.simulated = p_simulated;
  if inside <> p_partner_cents then perform private.require_note(p_note); end if;
  insert into public.balance_checks (environment, internal_cents, partner_cents, note) values (case when p_simulated then 'simulation' else 'live' end, inside, p_partner_cents, nullif(trim(p_note), '')) returning difference_cents into diff;
  return diff;
end $$;

-- Leituras --------------------------------------------------------------------
create function private.finance_stage(s public.services) returns text language sql stable security definer set search_path = '' as $$
  select case
    when s.status = 'cancelled' then case when exists (select 1 from public.ledger_transactions where service_id = s.id and kind = 'cancellation') then 'reserve_released' else 'cancelled' end
    when exists (select 1 from public.service_disputes where service_id = s.id and resolved_at is null) then 'contested'
    when s.status in ('available', 'negotiating') then 'awaiting_hire' when s.status in ('professional_selected', 'awaiting_pickup') then 'reserved' when s.status = 'in_progress' then 'in_transit'
    when s.status = 'delivered' then case when s.confirm_reminded then 'awaiting_company' else 'proof_sent' end
    when s.status = 'paid' then 'payment_done'
    when exists (select 1 from public.ledger_transactions where service_id = s.id and kind = 'release') then 'payment_requested' else 'confirmed' end $$;
create function public.service_money(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s public.services; fin boolean := private.has_role('admin', 'finance');
begin
  if not coalesce(private.can_see_service(p_id), false) then return null; end if;
  select * into s from public.services where id = p_id;
  return jsonb_build_object('stage', private.finance_stage(s), 'confirm_by', s.confirm_by, 'test', (select is_test from public.companies where id = s.company_id),
    'dispute', (select jsonb_build_object('reason', reason, 'at', opened_at, 'resolution', resolution, 'note', note) from public.service_disputes where service_id = s.id order by opened_at desc limit 1),
    'operation', (select jsonb_build_object('id', id, 'code', code, 'status', status, 'error', last_error, 'environment', environment, 'finance', coalesce(fin, false)) from public.partner_operations where service_id = s.id and kind = 'payout'));
end $$;
create function public.wallet(p_company uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare b jsonb;
begin
  b := public.finance_balances('company', p_company);
  return (with t as (select t.kind, t.service_id, sum(e.amount_cents) filter (where e.direction = 'credit') credit, sum(e.amount_cents) filter (where e.direction = 'debit') debit
      from public.ledger_transactions t join public.ledger_entries e on e.transaction_id = t.id join public.ledger_accounts a on a.id = e.account_id where a.company_id = p_company and t.kind in ('deposit', 'company_refund', 'service_confirmed') and not private.is_reversed(t.id) group by t.id)
    select jsonb_build_object('available', coalesce((b ->> 'company_credit')::bigint, 0), 'reserved', coalesce((b ->> 'company_reserved')::bigint, 0), 'refunding', coalesce((b ->> 'company_refunding')::bigint, 0),
      'deposited', coalesce(sum(credit) filter (where kind = 'deposit'), 0), 'refunded', coalesce(sum(debit) filter (where kind = 'company_refund'), 0),
      'used', coalesce(sum(debit) filter (where kind = 'service_confirmed' and s.status = 'paid'), 0), 'paying', coalesce(sum(debit) filter (where kind = 'service_confirmed' and s.status <> 'paid'), 0),
      'test', (select is_test from public.companies where id = p_company), 'mode', (select private.money_mode(is_test) from public.companies where id = p_company))
    from t left join public.services s on s.id = t.service_id);
end $$;
create function public.wallet_totals(p_simulated boolean) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_finance();
  return (with l as (select t.id, t.kind tkind, a.kind akind, case e.direction when 'credit' then e.amount_cents else -e.amount_cents end v, private.is_reversed(t.id) undone
      from public.ledger_entries e join public.ledger_accounts a on a.id = e.account_id join public.ledger_transactions t on t.id = e.transaction_id where t.simulated = p_simulated)
    select jsonb_build_object('deposited', coalesce(-sum(v) filter (where akind = 'mlog_bank' and tkind = 'deposit' and not undone), 0), 'available', coalesce(sum(v) filter (where akind = 'company_credit'), 0), 'reserved', coalesce(sum(v) filter (where akind = 'company_reserved'), 0),
      'refunding', coalesce(sum(v) filter (where akind = 'company_refunding'), 0), 'owed', coalesce(sum(v) filter (where akind in ('professional_held', 'professional_payable', 'professional_blocked')), 0),
      'paid', coalesce(sum(v) filter (where akind = 'mlog_bank' and tkind = 'payout' and not undone), 0), 'refunded', coalesce(sum(v) filter (where akind = 'mlog_bank' and tkind = 'company_refund' and not undone), 0),
      'fees', coalesce(sum(v) filter (where akind = 'mlog_fee_revenue'), 0), 'partner', coalesce(-sum(v) filter (where akind = 'mlog_bank'), 0),
      'mode', private.money_mode(p_simulated), 'issues', jsonb_array_length(private.divergences(p_simulated))) from l);
end $$;
create function private.divergences(p_simulated boolean) returns jsonb language sql stable security definer set search_path = '' as $$
  with env as (select case when p_simulated then 'simulation' else 'live' end e), x as (
    select 'event' type, v.id::text id, v.received_at at, v.error, v.amount_cents, v.outcome, o.kind, o.code, o.amount_cents expected, o.service_id, coalesce(c.trade_name, c.legal_name, p.full_name) who, o.kind = 'deposit' and v.outcome = 'succeeded' and v.error in ('amount_mismatch', 'operation_cancelled') acceptable
      from public.partner_events v left join public.partner_operations o on o.id = v.operation_id left join public.companies c on c.id = o.company_id left join public.professionals p on p.id = o.professional_id, env
      where v.status = 'review' and coalesce(o.environment, 'live') = env.e
    union all select case o.status when 'failed' then 'failed' else 'stale' end, o.id::text, o.updated_at, o.last_error, o.amount_cents, null, o.kind, o.code, o.amount_cents, o.service_id, coalesce(c.trade_name, c.legal_name, p.full_name), false
      from public.partner_operations o left join public.companies c on c.id = o.company_id left join public.professionals p on p.id = o.professional_id, env
      where o.environment = env.e and ((o.status = 'failed' and o.kind <> 'deposit') or (o.kind <> 'deposit' and o.status in ('pending', 'processing') and o.updated_at < now() - interval '24 hours'))
    union all select 'dispute', d.service_id::text, d.opened_at, d.reason, f.total_cents, null, null, s.code, null, s.id, coalesce(c.trade_name, c.legal_name), false
      from public.service_disputes d join public.services s on s.id = d.service_id join public.companies c on c.id = s.company_id left join public.service_financials f on f.service_id = s.id where d.resolved_at is null and c.is_test = p_simulated
    union all select 'balance', b.id::text, b.created_at, b.note, b.difference_cents, null, null, null, b.internal_cents, null, null, false
      from (select * from public.balance_checks, env where environment = env.e order by id desc limit 1) b where b.difference_cents <> 0)
  select coalesce(jsonb_agg(to_jsonb(x) order by x.at), '[]') from x $$;
create function public.list_divergences(p_simulated boolean) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform private.require_finance(); return private.divergences(p_simulated); end $$;
-- Movimentações com filtros. "transaction" aceita o número do lançamento ou o identificador do parceiro.
create function public.wallet_movements(q jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r jsonb; page integer := greatest(coalesce((q ->> 'page')::int, 1), 1);
  co text := nullif(trim(q ->> 'company'), ''); pro text := nullif(trim(q ->> 'professional'), ''); tx text := nullif(trim(q ->> 'transaction'), '');
begin
  perform private.require_finance();
  with base as (
    select t.id, t.seq, t.kind, t.description, t.created_at, s.code service_code, coalesce(c.trade_name, c.legal_name) company, p.full_name professional, w.cents, coalesce(o.status, private.payment_status(t.id, t.kind, t.service_id)) status, m.method, m.reference
    from public.ledger_transactions t left join public.services s on s.id = t.service_id
      cross join lateral (select max(a.company_id::text)::uuid company_id, max(a.professional_id::text)::uuid professional_id, sum(e.amount_cents) filter (where e.direction = 'debit') cents from public.ledger_entries e join public.ledger_accounts a on a.id = e.account_id where e.transaction_id = t.id) w
      left join public.companies c on c.id = coalesce(s.company_id, w.company_id) left join public.professionals p on p.id = coalesce(w.professional_id, s.professional_id)
      left join public.payments m on m.transaction_id = t.id left join public.partner_operations o on o.transaction_id = t.id
    where t.simulated = coalesce((q ->> 'simulated')::boolean, false)
      and (q ->> 'from' is null or t.created_at >= (q ->> 'from')::date::timestamp at time zone 'America/Bahia') and (q ->> 'to' is null or t.created_at < ((q ->> 'to')::date + 1)::timestamp at time zone 'America/Bahia')
      and (nullif(q ->> 'kind', '') is null or t.kind = q ->> 'kind') and (nullif(q ->> 'service', '') is null or s.code::text = q ->> 'service')
      and (tx is null or t.seq::text = tx or m.reference = tx)
      and (co is null or strpos(lower(concat_ws(' ', c.trade_name, c.legal_name)), lower(co)) > 0) and (pro is null or strpos(lower(p.full_name), lower(pro)) > 0)
  ), kept as (select * from base where nullif(q ->> 'status', '') is null or status = q ->> 'status')
  select jsonb_build_object('count', (select count(*) from kept), 'rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.seq desc) from (select * from kept order by seq desc limit 50 offset (page - 1) * 50) x), '[]')) into r;
  return r;
end $$;

-- Funções já existentes, com os trechos que mudam ------------------------------
create or replace function private.post(p_kind text, p_description text, p_lines jsonb, p_service uuid DEFAULT NULL::uuid, p_key uuid DEFAULT NULL::uuid, p_reverses uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare tid uuid; a record; sim boolean;
begin
  -- Trava as contas em ordem fixa: dois lançamentos simultâneos não gastam o mesmo saldo.
  perform 1 from public.ledger_accounts
    where id in (select (l ->> 0)::bigint from jsonb_array_elements(p_lines) l) order by id for update;
  -- Dinheiro de teste nunca se mistura com o real no mesmo lançamento.
  select coalesce(bool_or(coalesce(c.is_test, p.is_test)), false) into sim from public.ledger_accounts l left join public.companies c on c.id = l.company_id left join public.professionals p on p.id = l.professional_id
    where l.id in (select (x ->> 0)::bigint from jsonb_array_elements(p_lines) x);
  if sim and exists (select 1 from public.ledger_accounts l left join public.companies c on c.id = l.company_id left join public.professionals p on p.id = l.professional_id
    where l.id in (select (x ->> 0)::bigint from jsonb_array_elements(p_lines) x) and not coalesce(c.is_test, p.is_test, true)) then perform private.fail('test_mismatch'); end if;
  insert into public.ledger_transactions (kind, description, service_id, request_key, reverses_id, simulated)
    values (p_kind, trim(p_description), p_service, p_key, p_reverses, sim) returning id into tid;
  insert into public.ledger_entries (transaction_id, account_id, direction, amount_cents)
    select tid, (l ->> 0)::bigint, (l ->> 1)::public.ledger_direction, (l ->> 2)::bigint
    from jsonb_array_elements(p_lines) l where (l ->> 2)::bigint <> 0;
  for a in select la.* from public.ledger_accounts la
    where la.id in (select account_id from public.ledger_entries where transaction_id = tid and direction = 'debit')
      and la.kind not in ('mlog_bank', 'mlog_fee_revenue') loop
    if private.balance(a.id) < 0 then
      raise exception 'insufficient_balance' using errcode = 'P0001';
    end if;
  end loop;
  perform private.check_balance(tid);
  return tid;
end $function$;

create or replace function private.confirm_service(sid uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services; f public.service_financials;
begin
  select * into strict s from public.services where id = sid for update;
  if not private.is_reserved(sid) then perform private.fail('invalid_stage'); end if;
  if s.professional_id is null then raise exception 'no_professional' using errcode = 'P0001'; end if;
  select * into strict f from public.service_financials where service_id = sid;
  return private.post('service_confirmed', 'Serviço ' || s.code || ' confirmado', jsonb_build_array(
    jsonb_build_array(private.account('company_reserved', s.company_id), 'debit', f.total_cents),
    jsonb_build_array(private.account('professional_held', null, s.professional_id), 'credit', f.professional_cents),
    jsonb_build_array(private.account('mlog_fee_revenue'), 'credit', f.fee_cents)), sid);
end $function$;

create or replace function private.cancel_service(sid uuid, by_company boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services; f public.service_financials; r jsonb; penalty bigint := 0; share bigint := 0;
begin
  select * into strict s from public.services where id = sid for update;
  if exists (select 1 from public.ledger_transactions where service_id = sid and kind in ('service_confirmed', 'cancellation')) then perform private.fail('invalid_stage'); end if;
  if not private.is_reserved(sid) then return null; end if; -- ainda sem contratação, não há valor reservado
  select * into strict f from public.service_financials where service_id = sid;
  r := f.rule_snapshot -> 'commercial';
  if by_company and s.professional_id is not null
    and s.starts_at < now() + make_interval(hours => (r ->> 'free_cancel_hours')::int) then
    penalty := round(f.contracted_cents * (r ->> 'late_cancel_bp')::int / 10000.0)::bigint;
    share := round(penalty * (r ->> 'late_cancel_professional_bp')::int / 10000.0)::bigint;
  end if;
  return private.post('cancellation', 'Cancelamento do serviço ' || s.code, jsonb_build_array(
    jsonb_build_array(private.account('company_reserved', s.company_id), 'debit', f.total_cents),
    jsonb_build_array(private.account('company_credit', s.company_id), 'credit', f.total_cents - penalty),
    jsonb_build_array(private.account('mlog_fee_revenue'), 'credit', penalty - share))
    || case when share > 0 then jsonb_build_array(jsonb_build_array(
      private.account('professional_payable', null, s.professional_id), 'credit', share)) else '[]'::jsonb end, sid);
end $function$;

create or replace function private.reopen(s services, new_status application_status, why text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.release_hold(s.id);
  update public.service_applications set status = new_status where service_id = s.id and professional_id = s.professional_id;
  update public.services set professional_id = null, vehicle_id = case when exists (select 1 from public.vehicles v where v.id = s.vehicle_id and v.owner_company_id is not null) then vehicle_id end where id = s.id;
  perform private.move_service(s.id, case when exists (select 1 from public.service_applications where service_id = s.id and status = 'applied')
    then 'negotiating' else 'available' end::public.service_status, why);
end $function$;

create or replace function private.payable_items(p uuid)
 RETURNS TABLE(service_id uuid, code bigint, kind text, cents bigint, since timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select t.service_id, s.code, t.kind, e.amount_cents, t.created_at
  from public.ledger_accounts a join public.ledger_entries e on e.account_id = a.id and e.direction = 'credit'
    join public.ledger_transactions t on t.id = e.transaction_id and t.kind in ('release', 'cancellation') join public.services s on s.id = t.service_id
  where a.kind = 'professional_payable' and a.professional_id = p
    and not exists (select 1 from public.payout_services o where o.service_id = t.service_id and not private.is_reversed(o.transaction_id))
    and not exists (select 1 from public.partner_operations x where x.service_id = t.service_id and x.kind = 'payout') $function$;

create or replace function private.payment_status(p_transaction uuid, p_kind text, p_service uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when p_kind = 'reversal' then 'reversal'
    when exists (select 1 from public.ledger_transactions where reverses_id = p_transaction) then 'reversed'
    when p_service is null then 'recorded'
    else (select case when bool_or(kind = 'cancellation') then 'cancelled' when exists (select 1 from public.payout_services o
          where o.service_id = p_service and not exists (select 1 from public.ledger_transactions x where x.reverses_id = o.transaction_id)) then 'paid'
        when bool_or(kind = 'release') then 'released' when bool_or(kind = 'service_confirmed') then 'held' when count(*) filter (where kind = 'reserve') > count(*) filter (where kind = 'reserve_release') then 'reserved' else 'unreserved' end
      from public.ledger_transactions where service_id = p_service) end;
$function$;

create or replace function private.eligibility(s services, p professionals)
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
  if m.requires_rntrc and p.rntrc is null then return 'missing_rntrc'; end if;
  if m.kind = 'freight' and not exists (select 1 from public.vehicles v where v.owner_professional_id = p.id and private.vehicle_ok(v, s)) then
    return 'missing_vehicle';
  end if;
  if exists (select 1 from public.services o where o.professional_id = p.id and o.id <> s.id and o.status in ('awaiting_pickup', 'in_progress')
      and tstzrange(o.starts_at, coalesce(o.due_at, o.starts_at), '[]') && tstzrange(s.starts_at, coalesce(s.due_at, s.starts_at), '[]')) then return 'busy'; end if;
  return null;
end $function$;

create or replace function private.open_payments()
 RETURNS TABLE(id uuid, transaction_id uuid, seq bigint, kind text, description text, who text, paid_on date, reference text, cents bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.id, t.id, t.seq, t.kind, t.description, (select coalesce(max(coalesce(c.trade_name, c.legal_name)), max(f.full_name)) from public.ledger_entries e join public.ledger_accounts a on a.id = e.account_id
      left join public.companies c on c.id = a.company_id left join public.professionals f on f.id = a.professional_id where e.transaction_id = t.id),
    p.paid_on, p.reference, (select sum(case when e.direction = 'debit' then e.amount_cents else -e.amount_cents end)::bigint from public.ledger_entries e
      join public.ledger_accounts a on a.id = e.account_id and a.kind = 'mlog_bank' where e.transaction_id = t.id)
  from public.payments p join public.ledger_transactions t on t.id = p.transaction_id
  where not t.simulated and not private.is_reversed(t.id) and not exists (select 1 from public.reconciliation_items i where i.payment_id = p.id) $function$;

create or replace function public.publish_service(d jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid := (d ->> 'company_id')::uuid; m public.service_modalities; v public.vehicles; sid uuid; vtype bigint := (d ->> 'vehicle_type_id')::bigint;
  begins timestamptz := (d ->> 'starts_at')::timestamptz; ends timestamptz := (d ->> 'due_at')::timestamptz; n integer := coalesce((d ->> 'units')::int, 1);
  area text := nullif(trim(d ->> 'areas'), ''); dest text := nullif(trim(d ->> 'destination'), ''); halts integer;
begin
  if cid is null or not (private.is_ops() or cid in (select private.my_companies())) then raise exception 'forbidden' using errcode = '42501'; end if;
  perform 1 from public.companies where id = cid and status = 'approved' for update;
  if not found then perform private.fail('company_not_approved'); end if;
  select * into m from public.service_modalities where id = (d ->> 'modality_id')::bigint and active;
  if m.id is null then perform private.fail('invalid_modality'); end if;
  if exists (select 1 from jsonb_each_text(d) where length(value) > 1000) or length(d ->> 'origin') > 200 or length(d ->> 'destination') > 200 then perform private.fail('too_long'); end if;
  if length(trim(coalesce(d ->> 'origin', ''))) < 5 then perform private.fail('missing_origin'); end if;
  -- Na carga com veículo do motorista, a entrega é descrita por paradas e bairros.
  if m.kind = 'freight' then
    if coalesce(d ->> 'stops', '') !~ '^[0-9]{1,3}$' or (d ->> 'stops')::int not between 1 and 200 then perform private.fail('invalid_stops'); end if;
    if length(coalesce(area, '')) < 3 then perform private.fail('missing_areas'); end if;
    halts := (d ->> 'stops')::int;
    dest := case when m.unit = 'per_service' then coalesce(dest, rpad(left(area, 200), 5)) end;
  else area := null; end if;
  if m.unit = 'per_service' and (length(coalesce(dest, '')) < 5 or nullif(d ->> 'destination_region_id', '') is null) then perform private.fail('missing_destination'); end if;
  if begins is null or begins <= now() or begins > now() + interval '1 year' then perform private.fail('invalid_start'); end if;
  if ends is null or ends <= begins or ends > begins + interval '90 days' then perform private.fail('invalid_end'); end if;
  if m.unit = 'per_service' then n := 1; elsif n not between 1 and 60 then perform private.fail('invalid_units'); end if;
  if nullif(d ->> 'vehicle_id', '') is not null then
    select * into v from public.vehicles where id = (d ->> 'vehicle_id')::uuid and owner_company_id = cid and active;
    if v.id is null or m.kind not in ('driver_daily', 'driver_trip') then perform private.fail('invalid_vehicle'); end if;
    vtype := v.vehicle_type_id;
  end if;
  if m.kind = 'helper_daily' then vtype := null;
  elsif not exists (select 1 from public.vehicle_types where id = vtype and active) then perform private.fail('invalid_type'); end if;
  if not exists (select 1 from public.regions where id = (d ->> 'origin_region_id')::bigint and active)
    or (nullif(d ->> 'destination_region_id', '') is not null and not exists (select 1 from public.regions where id = (d ->> 'destination_region_id')::bigint)) then perform private.fail('invalid_region'); end if;
  insert into public.services (company_id, modality_id, origin, origin_region_id, destination, destination_region_id, starts_at, due_at,
    vehicle_type_id, vehicle_id, weight_kg, volume_m3, unit_price_cents, units, notes, stops, areas)
  values (cid, m.id, trim(d ->> 'origin'), (d ->> 'origin_region_id')::bigint, dest, nullif(d ->> 'destination_region_id', '')::bigint,
    begins, ends, vtype, v.id, nullif(d ->> 'weight_kg', '')::numeric, nullif(d ->> 'volume_m3', '')::numeric, (d ->> 'unit_price_cents')::bigint, n, nullif(trim(d ->> 'notes'), ''), halts, area)
  returning id into sid;
  insert into public.service_status_history (service_id, to_status) values (sid, 'available');
  perform private.price_service(sid);
  -- A empresa partiu de um veículo: o convite sai junto, e nada é publicado se ele não servir.
  if nullif(d ->> 'wanted_vehicle', '') is not null then perform public.choose_vehicle(sid, (d ->> 'wanted_vehicle')::uuid); end if;
  return sid;
end $function$;

create or replace function public.choose_professional(p_service uuid, p_professional uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services := private.service_for(p_service, 'company'); p public.professionals; why text;
begin
  perform private.require_status(s, 'available', 'negotiating');
  if s.starts_at <= now() then perform private.fail('invalid_stage'); end if;
  select * into p from public.professionals where id = p_professional;
  if p.id is null then perform private.fail('not_found'); end if;
  if exists (select 1 from public.service_applications where service_id = s.id and professional_id = p.id and status in ('declined', 'withdrawn')) then perform private.fail('offer_declined'); end if;
  why := private.eligibility(s, p);
  if why is not null then perform private.fail(why); end if;
  insert into public.service_applications (service_id, professional_id, status) values (s.id, p.id, 'invited')
    on conflict (service_id, professional_id) do update set status = 'invited';
  update public.services set professional_id = p.id where id = s.id;
  perform private.hold_for_hire(s.id);
  perform private.move_service(s.id, 'professional_selected');
  perform private.notify_professional(p.id, s.id, 'Você foi escolhido para o serviço ' || s.code, 'Abra o serviço para aceitar ou recusar.');
end $function$;

create or replace function public.deliver_service(p_service uuid, p_path text, p_receiver text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services := private.service_for(p_service, 'professional');
begin
  perform private.require_status(s, 'in_progress', 'delivered');
  if length(trim(coalesce(p_receiver, ''))) not between 3 and 120 then perform private.fail('missing_receiver'); end if;
  perform private.require_file(p_path, 'service/' || s.id);
  insert into public.service_proofs (service_id, storage_path, receiver_name) values (s.id, p_path, trim(p_receiver));
  if s.status = 'in_progress' then
    update public.services set confirm_reminded = false, confirm_by = now() + make_interval(hours => coalesce((select (rule_snapshot #>> '{commercial,confirm_hours}')::int from public.service_financials where service_id = s.id), 72)) where id = s.id;
    perform private.move_service(s.id, 'delivered');
    perform private.notify_company(s.company_id, s.id, 'Serviço ' || s.code || ' concluído', 'Confira o comprovante e confirme. Sem resposta no prazo, a confirmação é automática.');
  end if;
end $function$;

create or replace function public.confirm_delivery(p_service uuid, p_rating integer, p_comment text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services := private.service_for(p_service, 'company'); own boolean := s.company_id in (select private.my_companies());
begin
  perform private.require_status(s, 'delivered');
  if own then
    if p_rating is null or p_rating not between 1 and 5 then perform private.fail('missing_rating'); end if;
    insert into public.service_reviews (service_id, rating, comment) values (s.id, p_rating, nullif(trim(left(p_comment, 500)), ''));
  else perform private.require_note(p_comment); end if;
  if not own and exists (select 1 from public.service_disputes where service_id = s.id and resolved_at is null) then perform private.fail('open_dispute'); end if;
  update public.service_disputes set resolution = 'withdrawn', resolved_by = auth.uid(), resolved_at = now() where service_id = s.id and resolved_at is null;
  perform private.confirm_service(s.id);
  perform private.move_service(s.id, 'awaiting_payment', case when not own then 'Confirmado pela MLOG: ' || p_comment end);
  perform private.notify_professional(s.professional_id, s.id, 'Serviço ' || s.code || ' confirmado', 'Informe a nota fiscal, se for exigida, para liberar o valor.');
  perform private.after_confirm(s.id);
end $function$;

create or replace function public.cancel_service(p_service uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services := private.service_for(p_service, 'company'); own boolean := s.company_id in (select private.my_companies());
begin
  perform private.require_note(p_reason);
  if own then perform private.require_status(s, 'available', 'negotiating', 'professional_selected', 'awaiting_pickup');
  else perform private.require_status(s, 'available', 'negotiating', 'professional_selected', 'awaiting_pickup', 'in_progress', 'delivered'); end if;
  -- Multa só depois do aceite: quem foi apenas escolhido ainda não assumiu o serviço.
  if s.status = 'professional_selected' then update public.services set professional_id = null where id = s.id; end if;
  update public.service_disputes set resolution = 'cancelled', note = p_reason, resolved_by = auth.uid(), resolved_at = now() where service_id = s.id and resolved_at is null;
  perform private.cancel_service(s.id, own);
  if s.professional_id is not null then perform private.start_payout(s.id); end if;
  if s.professional_id is not null then perform private.notify_professional(s.professional_id, s.id, 'Serviço ' || s.code || ' cancelado', p_reason); end if;
  if not own then perform private.notify_company(s.company_id, s.id, 'Serviço ' || s.code || ' cancelado pela MLOG', p_reason); end if;
  perform private.move_service(s.id, 'cancelled', p_reason);
end $function$;

create or replace function public.release_payment(p_service uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services;
begin
  perform private.require_finance();
  select * into strict s from public.services where id = p_service for update;
  perform private.require_status(s, 'awaiting_payment');
  perform private.release_and_pay(s.id);
end $function$;

create or replace function public.record_deposit(p_company uuid, p_amount_cents bigint, p_paid_on date, p_reference text, p_request_key uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare tid uuid;
begin
  perform private.require_finance();
  perform private.require_manual((select is_test from public.companies where id = p_company));
  perform private.check_paid_on(p_paid_on);
  tid := private.post_deposit(p_company, p_amount_cents, p_paid_on, p_reference, p_request_key, 'manual');
  return tid;
end $function$;

create or replace function public.record_payout(p_professional uuid, p_services uuid[], p_paid_on date, p_reference text, p_request_key uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare tid uuid; total bigint; n integer; codes text; account uuid; sid uuid;
begin
  perform private.require_finance();
  perform private.require_manual((select is_test from public.professionals where id = p_professional));
  perform private.check_paid_on(p_paid_on);
  if length(trim(coalesce(p_reference, ''))) < 3 then perform private.fail('missing_reference'); end if;
  perform 1 from public.professionals where id = p_professional for update;
  if exists (select 1 from public.ledger_transactions where request_key = p_request_key) then
    raise exception 'request_key' using errcode = '23505';
  end if;
  select id into account from public.payment_accounts where professional_id = p_professional and active;
  if account is null then perform private.fail('missing_account'); end if;
  select sum(cents), count(*), string_agg(code::text, ', ' order by code) into total, n, codes from private.payable_items(p_professional) where service_id = any (p_services);
  if n = 0 or n <> (select count(distinct x) from unnest(p_services) x) then perform private.fail('payout_changed'); end if;
  tid := private.post('payout', 'Repasse, ' || case when n = 1 then 'serviço ' else 'serviços ' end || codes, jsonb_build_array(
    jsonb_build_array(private.account('professional_payable', null, p_professional), 'debit', total),
    jsonb_build_array(private.account('mlog_bank'), 'credit', total)), null, p_request_key);
  insert into public.payments (transaction_id, paid_on, reference, payment_account_id) values (tid, p_paid_on, trim(p_reference), account);
  for sid in select distinct unnest(p_services) loop
    insert into public.payout_services (transaction_id, service_id) values (tid, sid);
    if exists (select 1 from public.services where id = sid and status = 'awaiting_payment') then perform private.move_service(sid, 'paid'); end if;
  end loop;
  insert into public.notifications (user_id, title, body) select user_id, 'Repasse registrado', 'Veja o valor no seu extrato.' from public.professionals where id = p_professional and user_id is not null;
  return tid;
end $function$;

create or replace function public.send_payment_instructions(p_id uuid, p_text text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.credit_requests;
begin
  perform private.require_finance();
  perform private.require_manual((select c.is_test from public.credit_requests q join public.companies c on c.id = q.company_id where q.id = p_id));
  if length(trim(coalesce(p_text, ''))) not between 10 and 1000 then perform private.fail('missing_instructions'); end if;
  update public.credit_requests set instructions = trim(p_text), status = 'waiting_payment' where id = p_id and status in ('open', 'waiting_payment') returning * into r;
  if r.id is null then perform private.fail('request_changed'); end if;
  perform private.notify_company(r.company_id, null, 'Crédito: dados de pagamento prontos', 'Abra Finanças para ver como pagar o pedido nº ' || r.code || '.');
end $function$;

create or replace function public.request_credit(p_amount_cents bigint, p_due_on date)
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
  if (select count(*) from public.credit_requests where company_id = cid and status in ('open', 'waiting_payment')) >= 5 then perform private.fail('too_many_requests'); end if;
  insert into public.credit_requests (company_id, amount_cents, due_on) values (cid, p_amount_cents, p_due_on) returning id into rid;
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

create or replace function public.cancel_credit_request(p_id uuid, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.credit_requests; staff boolean := coalesce(private.has_role('admin', 'finance'), false);
begin
  select * into r from public.credit_requests where id = p_id and (staff or company_id in (select private.my_companies())) for update;
  if r.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if r.status not in ('open', 'waiting_payment') then perform private.fail('request_changed'); end if;
  if staff and length(trim(coalesce(p_reason, ''))) not between 5 and 200 then perform private.fail('missing_reason'); end if;
  update public.partner_operations set status = 'cancelled', updated_at = now() where credit_request_id = p_id and status in ('pending', 'processing');
  update public.credit_requests set status = 'cancelled', cancel_reason = case when staff then trim(p_reason) end where id = p_id;
  if staff then perform private.notify_company(r.company_id, null, 'Crédito: pedido nº ' || r.code || ' cancelado', trim(p_reason)); end if;
end $function$;

create or replace function public.set_balance_block(p_professional uuid, p_amount_cents bigint, p_block boolean, p_reason text, p_request_key uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare free bigint; held bigint;
begin
  perform private.require_finance();
  free := private.account('professional_payable', null, p_professional);
  held := private.account('professional_blocked', null, p_professional);
  -- O que já foi pedido ao parceiro não pode ser bloqueado.
  if p_block and private.balance(free) - coalesce((select sum(amount_cents) from public.partner_operations where kind = 'payout' and professional_id = p_professional and status in ('pending', 'processing')), 0) < p_amount_cents then perform private.fail('insufficient_balance'); end if;
  return private.post(case when p_block then 'block' else 'unblock' end, p_reason, jsonb_build_array(
    jsonb_build_array(case when p_block then free else held end, 'debit', p_amount_cents),
    jsonb_build_array(case when p_block then held else free end, 'credit', p_amount_cents)), null, p_request_key);
end $function$;

create or replace function public.reverse_transaction(p_transaction uuid, p_reason text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t public.ledger_transactions; tid uuid; sid uuid;
begin
  perform private.require_finance();
  select * into strict t from public.ledger_transactions where id = p_transaction;
  if t.service_id is not null or t.kind in ('reversal', 'refund_hold', 'refund_return') or exists (select 1 from public.partner_operations where transaction_id = t.id) then perform private.fail('not_reversible'); end if;
  if exists (select 1 from public.payments p join public.reconciliation_items i on i.payment_id = p.id where p.transaction_id = t.id) then perform private.fail('reconciled'); end if;
  tid := private.post('reversal', p_reason, (select jsonb_agg(jsonb_build_array(account_id,
      case direction when 'debit' then 'credit' else 'debit' end, amount_cents))
    from public.ledger_entries where transaction_id = t.id), null, null, t.id);
  for sid in select o.service_id from public.payout_services o join public.services s on s.id = o.service_id where o.transaction_id = t.id and s.status = 'paid' loop
    perform private.move_service(sid, 'awaiting_payment', 'Repasse estornado: ' || p_reason);
  end loop;
  for sid in select id from public.refund_requests where transaction_id = t.id loop perform private.set_refund(sid, 'processing', 'Pagamento estornado: ' || p_reason); end loop;
  return tid;
end $function$;

create or replace function public.finance_balances(p_view text, p_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r jsonb;
begin
  perform private.require_view(p_view, p_id);
  select coalesce(jsonb_object_agg(kind, cents), '{}') into r from (
    select a.kind, sum(case when (e.direction = 'credit') = (a.kind <> 'mlog_bank') then e.amount_cents else -e.amount_cents end) cents
    from public.ledger_accounts a join public.ledger_entries e on e.account_id = a.id
    where (p_view = 'mlog' and not exists (select 1 from public.ledger_transactions t where t.id = e.transaction_id and t.simulated)) or (p_view = 'company' and a.company_id = p_id) or (p_view = 'professional' and a.professional_id = p_id)
    group by a.kind) x;
  return r;
end $function$;

create or replace function public.statement(p_view text, p_id uuid, p_from date, p_to date, p_kind text DEFAULT NULL::text, p_page integer DEFAULT 1, p_size integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r jsonb; size constant integer := least(greatest(p_size, 1), 5000); main public.ledger_account_kind;
  since timestamptz := p_from::timestamp at time zone 'America/Bahia';
  until timestamptz := (p_to + 1)::timestamp at time zone 'America/Bahia';
begin
  perform private.require_view(p_view, p_id);
  main := case p_view when 'mlog' then 'mlog_bank' when 'company' then 'company_credit' else 'professional_payable' end;
  with moves as (
    select e.transaction_id tid, coalesce(sum(case when (e.direction = 'credit') = (main <> 'mlog_bank') then e.amount_cents else -e.amount_cents end)
      filter (where a.kind = main), 0)::bigint net
    from public.ledger_entries e join public.ledger_accounts a on a.id = e.account_id
    where (p_view = 'mlog' and not exists (select 1 from public.ledger_transactions t where t.id = e.transaction_id and t.simulated)) or (p_view = 'company' and a.company_id = p_id) or (p_view = 'professional' and a.professional_id = p_id)
    group by 1
  ), lines as (
    select t.*, m.net, sum(m.net) over (order by t.seq)::bigint balance from moves m join public.ledger_transactions t on t.id = m.tid
  ), period as (
    select * from lines where created_at >= since and created_at < until
  ), picked as (
    select * from period where p_kind is null or kind = any (string_to_array(p_kind, ','))
  ), shown as (
    select * from picked order by seq desc limit size offset (greatest(p_page, 1) - 1) * size
  )
  select jsonb_build_object(
    'opening_cents', coalesce((select balance from lines where created_at < since order by seq desc limit 1), 0),
    'closing_cents', coalesce((select balance from lines where created_at < until order by seq desc limit 1), 0),
    'credit_cents', (select coalesce(sum(net) filter (where net > 0), 0) from picked),
    'debit_cents', (select coalesce(-sum(net) filter (where net < 0), 0) from picked),
    'count', (select count(*) from picked), 'page_size', size,
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'seq', s.seq, 'kind', s.kind, 'description', s.description, 'created_at', s.created_at,
        'service_code', v.code, 'company', coalesce(c.trade_name, c.legal_name), 'professional', p.full_name,
        -- A taxa e o total são da relação entre empresa e MLOG: o profissional vê só o próprio valor.
        'gross_cents', case when p_view <> 'professional' then f.total_cents end,
        'fee_cents', case when p_view <> 'professional' then f.fee_cents end,
        'net_cents', f.professional_cents, 'credit_cents', greatest(s.net, 0), 'debit_cents', greatest(-s.net, 0),
        'balance_cents', s.balance, 'status', private.payment_status(s.id, s.kind, s.service_id)) order by s.seq desc)
      from shown s left join public.services v on v.id = s.service_id left join public.service_financials f on f.service_id = s.service_id
        left join lateral (select (array_agg(a.company_id) filter (where a.company_id is not null))[1] company_id,
            (array_agg(a.professional_id) filter (where a.professional_id is not null))[1] professional_id
          from public.ledger_entries e join public.ledger_accounts a on a.id = e.account_id where e.transaction_id = s.id) w on true
        left join public.companies c on c.id = coalesce(v.company_id, w.company_id)
        left join public.professionals p on p.id = coalesce(v.professional_id, w.professional_id)), '[]')) into r;
  return r;
end $function$;

create or replace function public.report(p_from date, p_to date, p_company uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare fin boolean := private.has_role('admin', 'finance'); r jsonb;
  since timestamptz := p_from::timestamp at time zone 'America/Bahia'; until timestamptz := (p_to + 1)::timestamp at time zone 'America/Bahia';
begin
  if not coalesce(fin or p_company in (select private.my_companies()), false) then raise exception 'forbidden' using errcode = '42501'; end if;
  with done as (
    select f.total_cents gross, f.fee_cents fee, f.professional_cents net, coalesce(c.trade_name, c.legal_name) company, c.id cid, p.full_name professional, p.id pid, m.name modality, g.city || '/' || g.state city
    from public.ledger_transactions t join public.services s on s.id = t.service_id join public.service_financials f on f.service_id = s.id join public.companies c on c.id = s.company_id
      join public.professionals p on p.id = s.professional_id join public.service_modalities m on m.id = s.modality_id join public.regions g on g.id = s.origin_region_id
    where t.kind = 'service_confirmed' and (p_company is not null or not t.simulated) and t.created_at >= since and t.created_at < until and (p_company is null or s.company_id = p_company)
  ), lines as (
    select 'company' dim, cid::text k, company name, gross, fee, net from done union all select 'professional', pid::text, professional, gross, fee, net from done
    union all select 'modality', modality, modality, gross, fee, net from done union all select 'city', city, city, gross, fee, net from done
  ), grouped as (select dim, k, max(name) name, count(*) services, sum(gross) gross, sum(fee) fee, sum(net) net from lines group by dim, k
  ), cancelled as (
    select t.id, coalesce(sum(e.amount_cents) filter (where a.kind = 'mlog_fee_revenue'), 0) mlog, coalesce(sum(e.amount_cents) filter (where a.kind = 'professional_payable'), 0) pro
    from public.ledger_transactions t join public.services s on s.id = t.service_id join public.ledger_entries e on e.transaction_id = t.id join public.ledger_accounts a on a.id = e.account_id
    where t.kind = 'cancellation' and (p_company is not null or not t.simulated) and t.created_at >= since and t.created_at < until and (p_company is null or s.company_id = p_company) group by t.id
  ), cash as (
    select t.kind, sum(e.amount_cents) cents from public.payments p join public.ledger_transactions t on t.id = p.transaction_id join public.ledger_entries e on e.transaction_id = t.id join public.ledger_accounts a on a.id = e.account_id
    where p.paid_on between p_from and p_to and (p_company is not null or not t.simulated) and not private.is_reversed(t.id) and case when p_company is null then a.kind = 'mlog_bank' else a.company_id = p_company end group by t.kind)
  select jsonb_build_object('services', (select count(*) from done), 'gross_cents', (select coalesce(sum(gross), 0) from done), 'fee_cents', (select coalesce(sum(fee), 0) from done), 'net_cents', (select coalesce(sum(net), 0) from done),
    'cancelled', (select count(*) from cancelled), 'penalty_mlog_cents', (select coalesce(sum(mlog), 0) from cancelled), 'penalty_professional_cents', (select coalesce(sum(pro), 0) from cancelled),
    'deposits_cents', coalesce((select cents from cash where kind = 'deposit'), 0), 'refunds_cents', coalesce((select cents from cash where kind = 'company_refund'), 0),
    'payouts_cents', case when p_company is null then coalesce((select cents from cash where kind = 'payout'), 0) end,
    'groups', (select coalesce(jsonb_object_agg(dim, list), '{}') from (select dim, jsonb_agg(jsonb_build_object('name', name, 'services', services, 'gross_cents', gross, 'fee_cents', fee, 'net_cents', net) order by gross desc, name) list
      from grouped where p_company is null or dim <> 'company' group by dim) x)) into r;
  return r;
end $function$;

create or replace function public.admin_dashboard()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
  if not private.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  select jsonb_build_object(
    'companies', (select count(*) from public.companies where not is_test),
    'companies_pending', (select count(*) from public.companies where status = 'pending' and not is_test),
    'professionals', (select count(*) from public.professionals where not is_test),
    'professionals_active', (select count(*) from public.professionals where status = 'approved' and not is_test),
    'professionals_pending', (select count(*) from public.professionals where status = 'pending' and not is_test),
    'late_services', (select count(*) from public.services where company_id not in (select id from public.companies where is_test) and ((status in ('available', 'negotiating', 'professional_selected', 'awaiting_pickup') and starts_at < now())
      or (status = 'in_progress' and due_at < now()))),
    'services', (select coalesce(jsonb_object_agg(status, n), '{}') from
      (select status, count(*) n from public.services where company_id not in (select id from public.companies where is_test) group by status) s),
    'finance', null) into result;
  if private.has_role('admin', 'finance') then
    result := result || jsonb_build_object('finance', (
      with e as (
        select t.created_at, a.kind account, coalesce(o.kind, t.kind) origin,
          case when le.direction = 'debit' then le.amount_cents else -le.amount_cents end v
        from public.ledger_entries le
        join public.ledger_accounts a on a.id = le.account_id
        join public.ledger_transactions t on t.id = le.transaction_id
        left join public.ledger_transactions o on o.id = t.reverses_id where not t.simulated),
      m as (select generate_series(
        date_trunc('month', now() at time zone 'America/Bahia') - interval '5 months',
        date_trunc('month', now() at time zone 'America/Bahia'), interval '1 month') as mo)
      select jsonb_build_object(
        'gross_cents', coalesce(sum(v) filter (where account = 'company_reserved' and origin = 'service_confirmed'), 0),
        'fee_cents', coalesce(-sum(v) filter (where account = 'mlog_fee_revenue'), 0),
        'credit_cents', coalesce(-sum(v) filter (where account in ('company_credit', 'company_reserved')), 0),
        'pending_cents', coalesce(-sum(v) filter (where account in
          ('professional_held', 'professional_payable', 'professional_blocked')), 0),
        'months', (select jsonb_agg(jsonb_build_object('month', to_char(mo, 'YYYY-MM'),
            'gross_cents', (select coalesce(sum(v), 0) from e where account = 'company_reserved'
              and origin = 'service_confirmed'
              and date_trunc('month', created_at at time zone 'America/Bahia') = mo),
            'fee_cents', (select coalesce(-sum(v), 0) from e where account = 'mlog_fee_revenue'
              and date_trunc('month', created_at at time zone 'America/Bahia') = mo)) order by mo) from m))
      from e));
  end if;
  return result;
end $function$;

create or replace function public.available_vehicles(p_region bigint DEFAULT NULL::bigint, p_type bigint DEFAULT NULL::bigint, p_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r jsonb; today date := (now() at time zone 'America/Bahia')::date;
begin
  if not (private.is_ops() or exists (select 1 from public.companies where id in (select private.my_companies()) and status = 'approved')) then raise exception 'forbidden' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.rating desc nulls last, x.done desc, x.id), '[]') into r from (
    select v.id, t.id type_id, t.name type, v.body, v.capacity_kg, split_part(p.full_name, ' ', 1) driver, p.city,
      (select count(*) from public.professional_regions g where g.professional_id = p.id) cities,
      (select round(avg(w.rating), 1) from public.service_reviews w join public.services o on o.id = w.service_id where o.professional_id = p.id) rating,
      (select count(*) from public.services o where o.professional_id = p.id and o.status in ('awaiting_payment', 'paid')) done
    from public.vehicles v join public.vehicle_types t on t.id = v.vehicle_type_id and t.active join public.professionals p on p.id = v.owner_professional_id
    where v.active and (private.is_ops() or p.is_test = (select bool_or(is_test) from public.companies where id in (select private.my_companies()))) and p.status = 'approved' and 'carrier' = any (p.kinds) and p.cnh_expires_on >= today and private.cnh_ok(p.cnh_category, t.cnh) and private.has_crlv(v, today)
      and exists (select 1 from public.service_modalities m where m.kind = 'freight' and m.active and (not m.requires_rntrc or p.rntrc is not null))
      and (p_id is null or v.id = p_id) and (p_type is null or t.id = p_type)
      and (p_region is null or exists (select 1 from public.professional_regions g where g.professional_id = p.id and g.region_id = p_region))
    order by rating desc nulls last, done desc, v.id limit 60) x;
  return r;
end $function$;

create or replace function private.email_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into private.email_items (user_id, notification_id, title, body, path, due_at)
  values (new.user_id, new.id, new.title, new.body, case when new.service_id is not null then '/conta/servicos/' || new.service_id when new.title like 'Repasse%' then '/conta/extrato' when new.title like 'Reembolso%' then '/conta/extrato/reembolsos' when new.title like 'Crédito%' then '/conta/extrato/saldo'
    when new.title like 'Contrato%' then '/conta/contrato' else '/conta' end, now() + interval '1 minute');
  return null;
end $function$;

create or replace function public.finish_account_deletion()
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
    union select id::text from public.vehicles where owner_professional_id = pid or owner_company_id = cid
    union select d.id::text from public.vehicle_documents d join public.vehicles v on v.id = d.vehicle_id where v.owner_professional_id = pid or v.owner_company_id = cid) i where x is not null;

  delete from public.contact_requests where lower(email) = mail;
  delete from public.professional_documents where professional_id = pid;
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

-- Reservas feitas na publicação, antes desta regra, voltam para o saldo.
do $$ declare s record; begin
  for s in select id from public.services where status in ('available', 'negotiating') loop perform private.release_hold(s.id); end loop;
end $$;
select cron.schedule('mlog-carteira', '*/10 * * * *', 'select private.wallet_tick()');

revoke execute on all functions in schema private from public;
do $$ declare f regprocedure; begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname in ('receive_partner_event', 'simulate_partner', 'retry_operation', 'review_partner_event', 'save_company_account', 'reveal_company_account',
      'review_company_account', 'request_refund', 'cancel_refund', 'review_refund', 'settle_refund', 'open_dispute', 'resolve_dispute', 'set_payment_settings', 'set_test_account', 'record_balance_check', 'service_money', 'wallet', 'wallet_totals', 'list_divergences', 'wallet_movements') loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
-- O webhook chega sem login: a assinatura é a credencial.
revoke execute on function public.receive_partner_event from authenticated;
grant execute on function public.receive_partner_event to anon;
