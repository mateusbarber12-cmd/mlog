-- Indicadores do painel. Valores financeiros vêm do livro-razão e só
-- aparecem para administrador e financeiro.
create function public.admin_dashboard() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not private.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  select jsonb_build_object(
    'companies', (select count(*) from public.companies),
    'companies_pending', (select count(*) from public.companies where status = 'pending'),
    'professionals', (select count(*) from public.professionals),
    'professionals_active', (select count(*) from public.professionals where status = 'approved'),
    'professionals_pending', (select count(*) from public.professionals where status = 'pending'),
    'late_services', (select count(*) from public.services where
      (status in ('available', 'negotiating', 'professional_selected', 'awaiting_pickup') and starts_at < now())
      or (status = 'in_progress' and due_at < now())),
    'services', (select coalesce(jsonb_object_agg(status, n), '{}') from
      (select status, count(*) n from public.services group by status) s),
    'finance', null) into result;
  if private.has_role('admin', 'finance') then
    result := result || jsonb_build_object('finance', (
      with e as (
        select t.created_at, a.kind account, coalesce(o.kind, t.kind) origin,
          case when le.direction = 'debit' then le.amount_cents else -le.amount_cents end v
        from public.ledger_entries le
        join public.ledger_accounts a on a.id = le.account_id
        join public.ledger_transactions t on t.id = le.transaction_id
        left join public.ledger_transactions o on o.id = t.reverses_id),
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
end $$;
revoke execute on function public.admin_dashboard from public, anon;
grant execute on function public.admin_dashboard to authenticated;

-- Configuração inicial (não são dados de operação).
insert into public.regions (city, area, state, active)
select c, 'Região Metropolitana de Salvador', 'BA', true from unnest(array[
  'Salvador', 'Camaçari', 'Candeias', 'Dias d''Ávila', 'Itaparica', 'Lauro de Freitas', 'Madre de Deus',
  'Mata de São João', 'Pojuca', 'São Francisco do Conde', 'São Sebastião do Passé', 'Simões Filho', 'Vera Cruz']) c;
insert into public.vehicle_types (name, cnh) values
  ('Moto', 'A'), ('Utilitário', 'B'), ('Van', 'B'), ('VUC', 'C'), ('3/4', 'C'), ('Toco', 'C'), ('Truck', 'C'), ('Bitruck', 'C'),
  ('Carreta', 'E'), ('Bitrem', 'E'), ('Rodotrem', 'E');
insert into public.service_modalities (name, kind, unit, requires_rntrc, requires_ciot, active) values
  ('Frete com veículo do motorista', 'freight', 'per_service', true, true, true),
  ('Motorista por diária', 'driver_daily', 'per_day', false, false, true),
  ('Motorista por viagem', 'driver_trip', 'per_service', false, false, true),
  ('Ajudante por diária', 'helper_daily', 'per_day', false, false, true);
insert into public.commercial_rules default values;
insert into public.document_types (name, kinds, has_expiry, required) values
  ('CNH', '{driver}', true, true),
  ('Documento com foto', '{helper}', false, true),
  ('Comprovante de residência', '{driver,helper}', false, true),
  ('Comprovante do CNPJ ou MEI', '{driver,helper}', false, true),
  ('Exame toxicológico', '{driver}', true, false),
  ('Certificado MOPP', '{driver}', true, false),
  ('Outro certificado', '{driver,helper}', true, false);
insert into public.fee_rules (percent_bp) values (1000);
insert into public.ledger_accounts (kind) values ('mlog_fee_revenue'), ('mlog_bank');
