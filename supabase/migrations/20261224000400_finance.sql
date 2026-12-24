-- Base financeira no modelo de créditos.
-- Depósito -> crédito -> reserva -> entrega confirmada (retido + taxa) -> liberado -> repasse.
-- Nada aqui movimenta dinheiro: são registros do que aconteceu no banco.

create function private.account(k public.ledger_account_kind, c uuid default null, p uuid default null) returns bigint
language plpgsql security definer set search_path = '' as $$
declare r bigint;
begin
  insert into public.ledger_accounts (kind, company_id, professional_id) values (k, c, p) on conflict do nothing;
  select id into r from public.ledger_accounts
    where kind = k and company_id is not distinct from c and professional_id is not distinct from p;
  return r;
end $$;

-- Saldo pelo lado credor: quanto a conta tem a favor do titular.
create function private.balance(a bigint) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case when direction = 'credit' then amount_cents else -amount_cents end), 0)::bigint
  from public.ledger_entries where account_id = a;
$$;

-- Único caminho de gravação no livro-razão. Linhas: [conta, 'debit'|'credit', centavos].
create function private.post(p_kind text, p_description text, p_lines jsonb,
  p_service uuid default null, p_key uuid default null, p_reverses uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare tid uuid; a record; floor_cents bigint;
begin
  -- Trava as contas em ordem fixa: dois lançamentos simultâneos não gastam o mesmo saldo.
  perform 1 from public.ledger_accounts
    where id in (select (l ->> 0)::bigint from jsonb_array_elements(p_lines) l) order by id for update;
  insert into public.ledger_transactions (kind, description, service_id, request_key, reverses_id)
    values (p_kind, trim(p_description), p_service, p_key, p_reverses) returning id into tid;
  insert into public.ledger_entries (transaction_id, account_id, direction, amount_cents)
    select tid, (l ->> 0)::bigint, (l ->> 1)::public.ledger_direction, (l ->> 2)::bigint
    from jsonb_array_elements(p_lines) l where (l ->> 2)::bigint <> 0;
  for a in select la.* from public.ledger_accounts la
    where la.id in (select account_id from public.ledger_entries where transaction_id = tid and direction = 'debit')
      and la.kind not in ('mlog_bank', 'mlog_fee_revenue') loop
    floor_cents := 0;
    if a.kind = 'company_credit' and p_kind = 'reserve' then
      select -credit_limit_cents into floor_cents from public.companies where id = a.company_id;
    end if;
    if private.balance(a.id) < floor_cents then
      raise exception 'insufficient_balance' using errcode = 'P0001';
    end if;
  end loop;
  perform private.check_balance(tid);
  return tid;
end $$;

create function private.require_finance() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('admin', 'finance') then raise exception 'forbidden' using errcode = '42501'; end if;
end $$;

-- Taxa: contrato, empresa, modalidade, padrão. No empate: veículo específico, maior faixa, mais recente.
create function private.quote(p_modality bigint, p_unit_price_cents bigint, p_units integer,
  p_company uuid, p_vehicle_type bigint, p_region bigint, volume integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare contracted bigint; f public.fee_rules; fee bigint; floor_price bigint;
  today date := (now() at time zone 'America/Bahia')::date;
begin
  if p_unit_price_cents is null or p_units is null or p_unit_price_cents <= 0 or p_units <= 0 then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;
  contracted := p_unit_price_cents * p_units;
  select r.* into f from public.fee_rules r left join public.company_contracts c on c.id = r.contract_id
  where r.active and r.valid_from <= today and (r.valid_to is null or r.valid_to >= today)
    and (r.contract_id is null or (c.company_id = p_company and c.valid_from <= today and (c.valid_to is null or c.valid_to >= today)))
    and (r.company_id is null or r.company_id = p_company)
    and (r.modality_id is null or r.modality_id = p_modality)
    and (r.vehicle_type_id is null or r.vehicle_type_id = p_vehicle_type)
    and volume >= r.monthly_units_from and (r.monthly_units_to is null or volume <= r.monthly_units_to)
  order by (r.contract_id is not null) desc, (r.company_id is not null) desc, (r.modality_id is not null) desc,
    (r.vehicle_type_id is not null) desc, r.monthly_units_from desc, r.valid_from desc, r.id desc
  limit 1;
  if f.id is null then raise exception 'no_fee_rule' using errcode = 'P0001'; end if;
  fee := round(contracted * f.percent_bp / 10000.0)::bigint + f.fixed_cents;
  fee := greatest(fee, coalesce(f.min_cents, 0));
  fee := least(fee, coalesce(f.max_cents, fee));
  select m.minimum_cents into floor_price from public.minimum_rates m
  where m.modality_id = p_modality and m.valid_from <= today and (m.valid_to is null or m.valid_to >= today)
    and (m.vehicle_type_id is null or m.vehicle_type_id = p_vehicle_type)
    and (m.region_id is null or m.region_id = p_region)
  order by (m.vehicle_type_id is not null) desc, (m.region_id is not null) desc, m.valid_from desc, m.id desc limit 1;
  return jsonb_build_object('contracted_cents', contracted, 'fee_cents', fee, 'professional_cents', contracted,
    'total_cents', contracted + fee, 'monthly_units', volume, 'minimum_cents', floor_price,
    'below_minimum', coalesce(p_unit_price_cents < floor_price, false), 'fee_rule', to_jsonb(f));
end $$;

-- Diárias e viagens que a empresa já publicou no mês.
create function private.month_units(p_company uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(units), 0)::int from public.services where company_id = p_company and status <> 'cancelled'
    and date_trunc('month', created_at at time zone 'America/Bahia') = date_trunc('month', now() at time zone 'America/Bahia');
$$;

create function public.quote_service(p_modality bigint, p_unit_price_cents bigint, p_units integer,
  p_company uuid default null, p_vehicle_type bigint default null, p_region bigint default null,
  p_monthly_units integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare volume integer;
begin
  if not private.is_staff() and (p_company is null or p_company not in (select private.my_companies())) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- O volume informado só vale para simulação da equipe.
  if private.is_staff() then volume := p_monthly_units; end if;
  return private.quote(p_modality, p_unit_price_cents, p_units, p_company, p_vehicle_type, p_region,
    coalesce(volume, private.month_units(p_company) + p_units));
end $$;

-- Etapas do serviço. Privadas: serão chamadas pelas mudanças de status.
create function private.reserve_service(sid uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s public.services; q jsonb; r public.commercial_rules;
begin
  select * into strict s from public.services where id = sid for update;
  -- O serviço já está gravado, então o volume do mês já o inclui.
  q := private.quote(s.modality_id, s.unit_price_cents, s.units, s.company_id, s.vehicle_type_id, s.origin_region_id, private.month_units(s.company_id));
  if (q ->> 'below_minimum')::boolean then raise exception 'below_minimum' using errcode = 'P0001'; end if;
  select * into strict r from public.commercial_rules where company_id = s.company_id or company_id is null
    order by company_id nulls last limit 1;
  insert into public.service_financials (service_id, contracted_cents, fee_cents, professional_cents, total_cents, rule_snapshot)
  values (sid, (q ->> 'contracted_cents')::bigint, (q ->> 'fee_cents')::bigint, (q ->> 'professional_cents')::bigint,
    (q ->> 'total_cents')::bigint, jsonb_build_object('fee', q -> 'fee_rule', 'commercial', to_jsonb(r)));
  return private.post('reserve', 'Reserva do serviço ' || s.code, jsonb_build_array(
    jsonb_build_array(private.account('company_credit', s.company_id), 'debit', q -> 'total_cents'),
    jsonb_build_array(private.account('company_reserved', s.company_id), 'credit', q -> 'total_cents')), sid);
end $$;

-- Impede confirmar, cancelar ou liberar duas vezes.
create function private.expect_stage(sid uuid, done text[], missing text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from unnest(done) k where not exists (
      select 1 from public.ledger_transactions where service_id = sid and kind = k))
  or exists (select 1 from public.ledger_transactions where service_id = sid and kind = any (missing)) then
    raise exception 'invalid_stage' using errcode = 'P0001';
  end if;
end $$;

create function private.confirm_service(sid uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s public.services; f public.service_financials;
begin
  select * into strict s from public.services where id = sid for update;
  perform private.expect_stage(sid, '{reserve}', '{service_confirmed,cancellation}');
  if s.professional_id is null then raise exception 'no_professional' using errcode = 'P0001'; end if;
  select * into strict f from public.service_financials where service_id = sid;
  return private.post('service_confirmed', 'Serviço ' || s.code || ' confirmado', jsonb_build_array(
    jsonb_build_array(private.account('company_reserved', s.company_id), 'debit', f.total_cents),
    jsonb_build_array(private.account('professional_held', null, s.professional_id), 'credit', f.professional_cents),
    jsonb_build_array(private.account('mlog_fee_revenue'), 'credit', f.fee_cents)), sid);
end $$;

create function private.release_service(sid uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s public.services; f public.service_financials; confirmed timestamptz; r jsonb;
begin
  select * into strict s from public.services where id = sid for update;
  perform private.expect_stage(sid, '{service_confirmed}', '{release}');
  select * into strict f from public.service_financials where service_id = sid;
  r := f.rule_snapshot -> 'commercial';
  select created_at into confirmed from public.ledger_transactions where service_id = sid and kind = 'service_confirmed';
  if now() < confirmed + make_interval(days => (r ->> 'release_days')::int) then
    raise exception 'too_early' using errcode = 'P0001';
  end if;
  if (r ->> 'requires_invoice')::boolean and nullif(trim(s.professional_invoice), '') is null then
    raise exception 'missing_invoice' using errcode = 'P0001';
  end if;
  return private.post('release', 'Valor do serviço ' || s.code || ' liberado', jsonb_build_array(
    jsonb_build_array(private.account('professional_held', null, s.professional_id), 'debit', f.professional_cents),
    jsonb_build_array(private.account('professional_payable', null, s.professional_id), 'credit', f.professional_cents)), sid);
end $$;

-- Multa só quando a empresa cancela fora do prazo e já há profissional no serviço.
create function private.cancel_service(sid uuid, by_company boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s public.services; f public.service_financials; r jsonb; penalty bigint := 0; share bigint := 0;
begin
  select * into strict s from public.services where id = sid for update;
  perform private.expect_stage(sid, '{reserve}', '{service_confirmed,cancellation}');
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
end $$;

create function private.check_paid_on(d date) returns void language plpgsql set search_path = '' as $$
begin
  if d is null or d > (now() at time zone 'America/Bahia')::date or d < date '2020-01-01' then
    raise exception 'invalid_date' using errcode = 'P0001';
  end if;
end $$;

-- Ações do financeiro ---------------------------------------------------
create function public.record_deposit(p_company uuid, p_amount_cents bigint, p_paid_on date,
  p_reference text, p_request_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare tid uuid;
begin
  perform private.require_finance();
  perform private.check_paid_on(p_paid_on);
  tid := private.post('deposit', 'Depósito ' || coalesce(nullif(trim(p_reference), ''), 'sem referência'), jsonb_build_array(
    jsonb_build_array(private.account('mlog_bank'), 'debit', p_amount_cents),
    jsonb_build_array(private.account('company_credit', p_company), 'credit', p_amount_cents)), null, p_request_key);
  insert into public.payments (transaction_id, paid_on, reference) values (tid, p_paid_on, p_reference);
  return tid;
end $$;

create function public.refund_company(p_company uuid, p_amount_cents bigint, p_paid_on date,
  p_reference text, p_request_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare tid uuid;
begin
  perform private.require_finance();
  perform private.check_paid_on(p_paid_on);
  tid := private.post('company_refund', 'Devolução ' || coalesce(nullif(trim(p_reference), ''), 'sem referência'), jsonb_build_array(
    jsonb_build_array(private.account('company_credit', p_company), 'debit', p_amount_cents),
    jsonb_build_array(private.account('mlog_bank'), 'credit', p_amount_cents)), null, p_request_key);
  insert into public.payments (transaction_id, paid_on, reference) values (tid, p_paid_on, p_reference);
  return tid;
end $$;

create function public.set_balance_block(p_professional uuid, p_amount_cents bigint, p_block boolean,
  p_reason text, p_request_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare free bigint; held bigint;
begin
  perform private.require_finance();
  free := private.account('professional_payable', null, p_professional);
  held := private.account('professional_blocked', null, p_professional);
  return private.post(case when p_block then 'block' else 'unblock' end, p_reason, jsonb_build_array(
    jsonb_build_array(case when p_block then free else held end, 'debit', p_amount_cents),
    jsonb_build_array(case when p_block then held else free end, 'credit', p_amount_cents)), null, p_request_key);
end $$;

-- Estorno de lançamento avulso. Os de serviço seguem o status do serviço.
create function public.reverse_transaction(p_transaction uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t public.ledger_transactions;
begin
  perform private.require_finance();
  select * into strict t from public.ledger_transactions where id = p_transaction;
  if t.service_id is not null or t.kind = 'reversal' then raise exception 'not_reversible' using errcode = 'P0001'; end if;
  return private.post('reversal', p_reason, (select jsonb_agg(jsonb_build_array(account_id,
      case direction when 'debit' then 'credit' else 'debit' end, amount_cents))
    from public.ledger_entries where transaction_id = t.id), null, null, t.id);
end $$;

revoke execute on all functions in schema private from public;
revoke execute on function public.quote_service, public.record_deposit, public.refund_company,
  public.set_balance_block, public.reverse_transaction from public, anon;
grant execute on function public.quote_service, public.record_deposit, public.refund_company,
  public.set_balance_block, public.reverse_transaction to authenticated;
