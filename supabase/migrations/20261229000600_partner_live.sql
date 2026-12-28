-- Asaas com dinheiro real. Entra DESLIGADO: nada muda até o administrador ativar na tela, com contratos publicados e as confirmações marcadas.
alter table public.payment_settings
  add column live_paused boolean not null default false,
  add column live_max_deposit_cents bigint not null default 5000 check (live_max_deposit_cents between 500 and 100000000),
  add column live_carrier boolean not null default false,
  add column live_since timestamptz;
alter table public.partner_operations add column dropped_at timestamptz;
comment on column public.payment_settings.live_paused is 'Freio de emergência: nenhum depósito novo e nenhum envio. O que já saiu continua sendo conferido.';
comment on column public.payment_settings.live_carrier is 'Carga com veículo do agregado em contas reais.';

create or replace function private.route_test_operation() returns trigger language plpgsql security definer set search_path = '' as $$
declare p text;
begin
  -- Nova tentativa: volta para a fila, sem a referência da anterior.
  if tg_op = 'UPDATE' then
    if new.provider <> 'simulador' and old.status = 'failed' and new.status in ('pending', 'processing') then
      new.status := 'pending'; new.partner_ref := null; new.pix_code := null; new.sending_at := null;
    end if;
    return new;
  end if;
  if new.environment <> 'simulation' then return new; end if;
  select test_provider into p from public.payment_settings;
  if p is null then return new; end if;
  new.provider := p;
  if new.status = 'processing' then new.status := 'pending'; end if;
  return new;
end $$;

-- Limite por depósito e freio de emergência, só para contas reais no Asaas.
create function private.guard_live_deposit() returns trigger language plpgsql security definer set search_path = '' as $$
declare s public.payment_settings;
begin
  select * into s from public.payment_settings;
  if s.provider is distinct from 'asaas' or (select is_test from public.companies where id = new.company_id) then return new; end if;
  if s.live_paused then perform private.fail('live_paused'); end if;
  if new.amount_cents < 500 then perform private.fail('deposit_minimum'); end if;
  if new.amount_cents > s.live_max_deposit_cents then perform private.fail('deposit_limit'); end if;
  return new;
end $$;
create trigger guard_live_deposit before insert on public.credit_requests for each row execute function private.guard_live_deposit();

-- Agregado em conta real só depois de liberado: CIOT, piso e contrato próprios.
create function private.guard_live_carrier() returns trigger language plpgsql security definer set search_path = '' as $$
declare s public.payment_settings;
begin
  if tg_op = 'UPDATE' and (new.professional_id is null or new.professional_id is not distinct from old.professional_id) then return new; end if;
  select * into s from public.payment_settings;
  if s.provider = 'asaas' and not s.live_carrier and (select kind from public.service_modalities where id = new.modality_id) = 'freight'
    and not (select is_test from public.companies where id = new.company_id) then perform private.fail('carrier_closed'); end if;
  return new;
end $$;
create trigger guard_live_carrier before insert or update of professional_id on public.services for each row execute function private.guard_live_carrier();

create or replace function public.receive_partner_event(p_body text, p_signature text) returns text language plpgsql security definer set search_path = '' as $$
declare b jsonb := private.partner_body(p_body, p_signature);
begin
  -- Recusa atrasada de uma tentativa antiga não derruba a tentativa atual.
  if b ->> 'outcome' = 'failed' and b ->> 'provider' in ('asaas', 'asaas-teste') and exists (select 1 from public.partner_operations o where o.id = (b ->> 'operation_id')::uuid and o.provider = b ->> 'provider' and o.partner_ref is distinct from b ->> 'external_id') then return 'ignored'; end if;
  return private.apply_event(b ->> 'provider', b ->> 'event_id', (b ->> 'operation_id')::uuid, b ->> 'outcome', (b ->> 'amount_cents')::bigint, b ->> 'external_id', b ->> 'detail');
end $$;

create or replace function public.claim_partner_operations(p_body text, p_signature text) returns jsonb language plpgsql security definer set search_path = '' as $$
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
      'due_on', (select q.due_on from public.credit_requests q where q.id = t.credit_request_id),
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
end $$;

-- A cobrança de um pedido cancelado foi apagada no parceiro: ninguém mais consegue pagar aquele Pix.
create function public.partner_operation_dropped(p_body text, p_signature text) returns void language plpgsql security definer set search_path = '' as $$
declare b jsonb := private.partner_body(p_body, p_signature);
begin
  update public.partner_operations set dropped_at = now(), pix_code = null where id = (b ->> 'operation_id')::uuid and provider = b ->> 'provider' and status = 'cancelled';
end $$;
-- Cancelado enquanto a cobrança era criada: guarda a referência para apagar depois.
create or replace function public.partner_operation_sent(p_body text, p_signature text) returns void language plpgsql security definer set search_path = '' as $$
declare b jsonb := private.partner_body(p_body, p_signature); o public.partner_operations;
begin
  select * into o from public.partner_operations where id = (b ->> 'operation_id')::uuid and provider = b ->> 'provider' for update;
  if o.id is null or coalesce(length(b ->> 'ref'), 0) not between 1 and 200 then perform private.fail('unknown_operation'); end if;
  if o.status = 'pending' and o.attempts = (b ->> 'attempt')::int then
    update public.partner_operations set status = 'processing', partner_ref = b ->> 'ref', pix_code = left(b ->> 'pix_code', 1000), updated_at = now() where id = o.id;
  elsif o.status = 'cancelled' and o.partner_ref is null then update public.partner_operations set partner_ref = b ->> 'ref', updated_at = now() where id = o.id;
  end if;
end $$;

create function private.published(a text) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.contract_versions where audience::text = a and published_at is not null) $$;
create function public.activate_live_partner(p_partner_ok boolean, p_lawyer_ok boolean, p_accountant_ok boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if not coalesce(p_partner_ok and p_lawyer_ok and p_accountant_ok, false) then perform private.fail('live_unconfirmed'); end if;
  if not private.published('company') or not private.published('professional') then perform private.fail('missing_terms'); end if;
  if not exists (select 1 from vault.decrypted_secrets where name = 'partner_webhook_key') then perform private.fail('partner_missing'); end if;
  update public.payment_settings set provider = 'asaas', partner_name = 'Asaas', manual_enabled = false, live_paused = false, live_since = coalesce(live_since, now()), updated_at = now() where id and provider is null;
  if not found then perform private.fail('request_changed'); end if;
end $$;
create function public.set_live_limits(p_paused boolean, p_max_cents bigint, p_carrier boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_max_cents is null or p_max_cents not between 500 and 100000000 then perform private.fail('invalid_amount'); end if;
  if p_carrier and not private.published('carrier') then perform private.fail('missing_terms'); end if;
  update public.payment_settings set live_paused = coalesce(p_paused, true), live_max_deposit_cents = p_max_cents, live_carrier = coalesce(p_carrier, false), updated_at = now() where id and provider = 'asaas';
  if not found then perform private.fail('partner_missing'); end if;
end $$;

create or replace function private.ping_partner() returns void language plpgsql security definer set search_path = '' as $$
declare u text;
begin
  if not exists (select 1 from public.partner_operations where provider in ('asaas', 'asaas-teste') and (status = 'pending' or status = 'processing' and created_at > now() - interval '35 days' or status = 'cancelled' and partner_ref is not null and dropped_at is null)) then return; end if;
  select decrypted_secret into u from vault.decrypted_secrets where name = 'partner_url';
  if u is not null then perform net.http_post(url := u, body := '{}'::jsonb, timeout_milliseconds := 25000); end if;
end $$;

revoke execute on function private.guard_live_deposit(), private.guard_live_carrier(), private.published(text) from public, anon, authenticated;
revoke execute on function public.partner_operation_dropped(text, text), public.activate_live_partner(boolean, boolean, boolean), public.set_live_limits(boolean, bigint, boolean) from public, anon, authenticated;
grant execute on function public.partner_operation_dropped(text, text) to anon;
grant execute on function public.activate_live_partner(boolean, boolean, boolean), public.set_live_limits(boolean, bigint, boolean) to authenticated;
