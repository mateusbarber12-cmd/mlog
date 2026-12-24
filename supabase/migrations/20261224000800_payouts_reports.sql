-- Repasses, conciliação com o extrato do banco e relatórios.
create function private.is_reversed(tid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ledger_transactions where reverses_id = tid) $$;

-- Valores liberados ao profissional e ainda não repassados, um por serviço.
create function private.payable_items(p uuid) returns table (service_id uuid, code bigint, kind text, cents bigint, since timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.service_id, s.code, t.kind, e.amount_cents, t.created_at
  from public.ledger_accounts a join public.ledger_entries e on e.account_id = a.id and e.direction = 'credit'
    join public.ledger_transactions t on t.id = e.transaction_id and t.kind in ('release', 'cancellation') join public.services s on s.id = t.service_id
  where a.kind = 'professional_payable' and a.professional_id = p
    and not exists (select 1 from public.payout_services o where o.service_id = t.service_id and not private.is_reversed(o.transaction_id)) $$;

create function public.list_payouts() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_finance();
  return (select coalesce(jsonb_agg(x order by x ->> 'name', x ->> 'id'), '[]') from (
    select jsonb_build_object('id', p.id, 'name', p.full_name, 'holder', (select holder_name from public.payment_accounts where professional_id = p.id and active),
      'masked', (select masked from public.payment_accounts where professional_id = p.id and active), 'balances', public.finance_balances('professional', p.id),
      'items', (select jsonb_agg(to_jsonb(i) order by i.since, i.code) from private.payable_items(p.id) i)) x
    from public.professionals p where exists (select 1 from private.payable_items(p.id))) q);
end $$;

create function public.record_payout(p_professional uuid, p_services uuid[], p_paid_on date, p_reference text, p_request_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare tid uuid; total bigint; n integer; codes text; account uuid; sid uuid;
begin
  perform private.require_finance();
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
end $$;

-- O estorno de um repasse devolve os serviços à fila.
create or replace function public.reverse_transaction(p_transaction uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t public.ledger_transactions; tid uuid; sid uuid;
begin
  perform private.require_finance();
  select * into strict t from public.ledger_transactions where id = p_transaction;
  if t.service_id is not null or t.kind = 'reversal' then perform private.fail('not_reversible'); end if;
  if exists (select 1 from public.payments p join public.reconciliation_items i on i.payment_id = p.id where p.transaction_id = t.id) then perform private.fail('reconciled'); end if;
  tid := private.post('reversal', p_reason, (select jsonb_agg(jsonb_build_array(account_id,
      case direction when 'debit' then 'credit' else 'debit' end, amount_cents))
    from public.ledger_entries where transaction_id = t.id), null, null, t.id);
  for sid in select o.service_id from public.payout_services o join public.services s on s.id = o.service_id where o.transaction_id = t.id and s.status = 'paid' loop
    perform private.move_service(sid, 'awaiting_payment', 'Repasse estornado: ' || p_reason);
  end loop;
  return tid;
end $$;

-- Conciliação ------------------------------------------------------------
create function private.open_payments() returns table (id uuid, transaction_id uuid, seq bigint, kind text, description text, who text, paid_on date, reference text, cents bigint)
language sql stable security definer set search_path = '' as $$
  select p.id, t.id, t.seq, t.kind, t.description, (select coalesce(max(coalesce(c.trade_name, c.legal_name)), max(f.full_name)) from public.ledger_entries e join public.ledger_accounts a on a.id = e.account_id
      left join public.companies c on c.id = a.company_id left join public.professionals f on f.id = a.professional_id where e.transaction_id = t.id),
    p.paid_on, p.reference, (select sum(case when e.direction = 'debit' then e.amount_cents else -e.amount_cents end)::bigint from public.ledger_entries e
      join public.ledger_accounts a on a.id = e.account_id and a.kind = 'mlog_bank' where e.transaction_id = t.id)
  from public.payments p join public.ledger_transactions t on t.id = p.transaction_id
  where not private.is_reversed(t.id) and not exists (select 1 from public.reconciliation_items i where i.payment_id = p.id) $$;
create function public.unmatched_payments() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_finance();
  return (select coalesce(jsonb_agg(to_jsonb(o) order by o.paid_on desc, o.seq desc), '[]') from private.open_payments() o);
end $$;

-- Linhas: [{id, date, cents, text}]. Liga sozinho só quando há uma única opção dos dois lados.
create function public.import_bank_statement(p_file text, p_lines jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare rid uuid; added integer;
begin
  perform private.require_finance();
  lock table public.reconciliation_items in share row exclusive mode;
  if jsonb_array_length(p_lines) not between 1 and 5000 then perform private.fail('invalid_file'); end if;
  insert into public.reconciliations (file_name, period_from, period_to) select left(p_file, 200), min((l ->> 'date')::date), max((l ->> 'date')::date) from jsonb_array_elements(p_lines) l returning id into rid;
  insert into public.reconciliation_items (reconciliation_id, external_id, occurred_on, amount_cents, description)
    select rid, nullif(l ->> 'id', ''), (l ->> 'date')::date, (l ->> 'cents')::bigint, left(l ->> 'text', 300) from jsonb_array_elements(p_lines) l where (l ->> 'cents')::bigint <> 0
    on conflict do nothing;
  get diagnostics added = row_count;
  if added = 0 then perform private.fail('nothing_new'); end if;
  with pairs as (
    select i.id item, o.id payment, count(*) over (partition by i.id) a, count(*) over (partition by o.id) b
    from public.reconciliation_items i join private.open_payments() o on o.cents = i.amount_cents and abs(o.paid_on - i.occurred_on) <= 3 where i.reconciliation_id = rid)
  update public.reconciliation_items i set payment_id = pairs.payment from pairs where pairs.item = i.id and a = 1 and b = 1;
  return rid;
end $$;
create function public.match_bank_line(p_item bigint, p_payment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.reconciliation_items;
begin
  perform private.require_finance();
  select * into strict i from public.reconciliation_items where id = p_item for update;
  if p_payment is not null and not exists (select 1 from private.open_payments() where id = p_payment and cents = i.amount_cents) then perform private.fail('match_changed'); end if;
  update public.reconciliation_items set payment_id = p_payment, note = null, confirmed_by = auth.uid() where id = p_item;
end $$;
create function public.explain_bank_line(p_item bigint, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_finance(); perform private.require_note(p_note);
  update public.reconciliation_items set note = trim(p_note), confirmed_by = auth.uid() where id = p_item and payment_id is null;
  if not found then perform private.fail('match_changed'); end if;
end $$;

-- Relatório por período. A empresa recebe só os próprios números.
create function public.report(p_from date, p_to date, p_company uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare fin boolean := private.has_role('admin', 'finance'); r jsonb;
  since timestamptz := p_from::timestamp at time zone 'America/Bahia'; until timestamptz := (p_to + 1)::timestamp at time zone 'America/Bahia';
begin
  if not coalesce(fin or p_company in (select private.my_companies()), false) then raise exception 'forbidden' using errcode = '42501'; end if;
  with done as (
    select f.total_cents gross, f.fee_cents fee, f.professional_cents net, coalesce(c.trade_name, c.legal_name) company, c.id cid, p.full_name professional, p.id pid, m.name modality, g.city || '/' || g.state city
    from public.ledger_transactions t join public.services s on s.id = t.service_id join public.service_financials f on f.service_id = s.id join public.companies c on c.id = s.company_id
      join public.professionals p on p.id = s.professional_id join public.service_modalities m on m.id = s.modality_id join public.regions g on g.id = s.origin_region_id
    where t.kind = 'service_confirmed' and t.created_at >= since and t.created_at < until and (p_company is null or s.company_id = p_company)
  ), lines as (
    select 'company' dim, cid::text k, company name, gross, fee, net from done union all select 'professional', pid::text, professional, gross, fee, net from done
    union all select 'modality', modality, modality, gross, fee, net from done union all select 'city', city, city, gross, fee, net from done
  ), grouped as (select dim, k, max(name) name, count(*) services, sum(gross) gross, sum(fee) fee, sum(net) net from lines group by dim, k
  ), cancelled as (
    select t.id, coalesce(sum(e.amount_cents) filter (where a.kind = 'mlog_fee_revenue'), 0) mlog, coalesce(sum(e.amount_cents) filter (where a.kind = 'professional_payable'), 0) pro
    from public.ledger_transactions t join public.services s on s.id = t.service_id join public.ledger_entries e on e.transaction_id = t.id join public.ledger_accounts a on a.id = e.account_id
    where t.kind = 'cancellation' and t.created_at >= since and t.created_at < until and (p_company is null or s.company_id = p_company) group by t.id
  ), cash as (
    select t.kind, sum(e.amount_cents) cents from public.payments p join public.ledger_transactions t on t.id = p.transaction_id join public.ledger_entries e on e.transaction_id = t.id join public.ledger_accounts a on a.id = e.account_id
    where p.paid_on between p_from and p_to and not private.is_reversed(t.id) and case when p_company is null then a.kind = 'mlog_bank' else a.company_id = p_company end group by t.kind)
  select jsonb_build_object('services', (select count(*) from done), 'gross_cents', (select coalesce(sum(gross), 0) from done), 'fee_cents', (select coalesce(sum(fee), 0) from done), 'net_cents', (select coalesce(sum(net), 0) from done),
    'cancelled', (select count(*) from cancelled), 'penalty_mlog_cents', (select coalesce(sum(mlog), 0) from cancelled), 'penalty_professional_cents', (select coalesce(sum(pro), 0) from cancelled),
    'deposits_cents', coalesce((select cents from cash where kind = 'deposit'), 0), 'refunds_cents', coalesce((select cents from cash where kind = 'company_refund'), 0),
    'payouts_cents', case when p_company is null then coalesce((select cents from cash where kind = 'payout'), 0) end,
    'groups', (select coalesce(jsonb_object_agg(dim, list), '{}') from (select dim, jsonb_agg(jsonb_build_object('name', name, 'services', services, 'gross_cents', gross, 'fee_cents', fee, 'net_cents', net) order by gross desc, name) list
      from grouped where p_company is null or dim <> 'company' group by dim) x)) into r;
  return r;
end $$;

revoke execute on all functions in schema private from public;
do $$ declare f text; begin
  foreach f in array array['list_payouts', 'record_payout', 'reverse_transaction', 'unmatched_payments', 'import_bank_statement', 'match_bank_line', 'explain_bank_line', 'report'] loop
    execute format('revoke execute on function public.%I from public, anon', f);
    execute format('grant execute on function public.%I to authenticated', f);
  end loop;
end $$;
