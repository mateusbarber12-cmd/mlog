-- Extrato e saldos. Visões: 'mlog' (caixa registrado), 'company' (crédito) e 'professional' (valor liberado).
create function private.require_view(p_view text, p_id uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(private.has_role('admin', 'finance')
    or (p_view = 'company' and p_id in (select private.my_companies()))
    or (p_view = 'professional' and p_id = private.my_professional()), false) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_view not in ('mlog', 'company', 'professional') or (p_view = 'mlog') <> (p_id is null) then
    perform private.fail('not_found');
  end if;
end $$;

-- Saldo por conta, sempre positivo quando a favor do titular.
create function public.finance_balances(p_view text, p_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform private.require_view(p_view, p_id);
  select coalesce(jsonb_object_agg(kind, cents), '{}') into r from (
    select a.kind, sum(case when (e.direction = 'credit') = (a.kind <> 'mlog_bank') then e.amount_cents else -e.amount_cents end) cents
    from public.ledger_accounts a join public.ledger_entries e on e.account_id = a.id
    where p_view = 'mlog' or (p_view = 'company' and a.company_id = p_id) or (p_view = 'professional' and a.professional_id = p_id)
    group by a.kind) x;
  return r;
end $$;

create function private.payment_status(p_transaction uuid, p_kind text, p_service uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p_kind = 'reversal' then 'reversal'
    when exists (select 1 from public.ledger_transactions where reverses_id = p_transaction) then 'reversed'
    when p_service is null then 'recorded'
    else (select case when bool_or(kind = 'cancellation') then 'cancelled' when exists (select 1 from public.payout_services o
          where o.service_id = p_service and not exists (select 1 from public.ledger_transactions x where x.reverses_id = o.transaction_id)) then 'paid'
        when bool_or(kind = 'release') then 'released' when bool_or(kind = 'service_confirmed') then 'held' else 'reserved' end
      from public.ledger_transactions where service_id = p_service) end;
$$;

create function public.statement(p_view text, p_id uuid, p_from date, p_to date, p_kind text default null, p_page integer default 1, p_size integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
    where p_view = 'mlog' or (p_view = 'company' and a.company_id = p_id) or (p_view = 'professional' and a.professional_id = p_id)
    group by 1
  ), lines as (
    select t.*, m.net, sum(m.net) over (order by t.seq)::bigint balance from moves m join public.ledger_transactions t on t.id = m.tid
  ), period as (
    select * from lines where created_at >= since and created_at < until
  ), picked as (
    select * from period where p_kind is null or kind = p_kind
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
end $$;

-- Lista de titulares com saldos, para o financeiro.
create function public.finance_holders(p_view text, p_search text default '', p_page integer default 1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb; term text := '%' || replace(replace(replace(trim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  perform private.require_finance();
  select coalesce(jsonb_agg(to_jsonb(h) || jsonb_build_object('balances', public.finance_balances(p_view, h.id)) order by h.name, h.id), '[]') into r
  from (select * from (
      select id, coalesce(trade_name, legal_name) name, legal_name other, status from public.companies where p_view = 'company'
      union all select id, full_name, full_name, status from public.professionals where p_view = 'professional') x
    where name ilike term or other ilike term order by name, id limit 21 offset (greatest(p_page, 1) - 1) * 20) h;
  return r;
end $$;

revoke execute on all functions in schema private from public;
revoke execute on function public.finance_balances, public.statement, public.finance_holders from public, anon;
grant execute on function public.finance_balances, public.statement, public.finance_holders to authenticated;
