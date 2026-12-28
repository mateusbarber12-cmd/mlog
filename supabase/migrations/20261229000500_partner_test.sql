-- Parceiro financeiro em ambiente de TESTE (Asaas sandbox), só para contas de teste. Contas reais seguem o que já existia:
-- continuam bloqueadas enquanto payment_settings.provider estiver vazio.
alter table public.payment_settings add column test_provider text check (test_provider = 'asaas-teste');
alter table public.partner_operations add column partner_ref text, add column pix_code text, add column sending_at timestamptz;
comment on column public.partner_operations.partner_ref is 'Identificador da cobrança ou transferência no parceiro, da tentativa atual.';

-- Operações de contas de teste saem do simulador e vão para o ambiente de teste do parceiro quando ele está ligado.
create function private.route_test_operation() returns trigger language plpgsql security definer set search_path = '' as $$
declare p text;
begin
  if new.environment <> 'simulation' then return new; end if;
  if tg_op = 'INSERT' then
    select test_provider into p from public.payment_settings;
    if p is null then return new; end if;
    new.provider := p;
    if new.status = 'processing' then new.status := 'pending'; end if;
  elsif new.provider <> 'simulador' and old.status = 'failed' and new.status = 'processing' then
    -- Nova tentativa: volta para a fila, sem a referência da anterior.
    new.status := 'pending'; new.partner_ref := null; new.pix_code := null; new.sending_at := null;
  end if;
  return new;
end $$;
create trigger route_test before insert or update of status on public.partner_operations for each row execute function private.route_test_operation();

-- Só o servidor do site conhece a chave que assina estes pedidos.
create function private.partner_body(p_body text, p_signature text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare k text; b jsonb;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'partner_webhook_key';
  if k is null then perform private.fail('partner_missing'); end if;
  if p_body is null or p_signature is null or length(p_body) > 10000
    or extensions.digest(encode(extensions.hmac(p_body, k, 'sha256'), 'hex'), 'sha256') is distinct from extensions.digest(lower(p_signature), 'sha256') then raise exception 'forbidden' using errcode = '42501'; end if;
  b := p_body::jsonb;
  if (b ->> 'sent_at')::timestamptz is null or abs(extract(epoch from now() - (b ->> 'sent_at')::timestamptz)) > 600 then raise exception 'forbidden' using errcode = '42501'; end if;
  return b;
end $$;

create or replace function public.receive_partner_event(p_body text, p_signature text) returns text language plpgsql security definer set search_path = '' as $$
declare b jsonb := private.partner_body(p_body, p_signature);
begin
  -- Recusa atrasada de uma tentativa antiga não derruba a tentativa atual.
  if b ->> 'outcome' = 'failed' and exists (select 1 from public.partner_operations o where o.id = (b ->> 'operation_id')::uuid and o.provider = b ->> 'provider' and o.partner_ref is distinct from b ->> 'external_id' and o.provider = 'asaas-teste') then return 'ignored'; end if;
  return private.apply_event(b ->> 'provider', b ->> 'event_id', (b ->> 'operation_id')::uuid, b ->> 'outcome', (b ->> 'amount_cents')::bigint, b ->> 'external_id', b ->> 'detail');
end $$;

-- Entrega ao servidor o que falta enviar e o que falta confirmar. "retry" avisa que uma tentativa anterior pode ter chegado ao parceiro.
create function public.claim_partner_operations(p_body text, p_signature text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare b jsonb := private.partner_body(p_body, p_signature); r jsonb;
begin
  with picked as (select id, sending_at from public.partner_operations where provider = b ->> 'provider' and status = 'pending' and (sending_at is null or sending_at < now() - interval '2 minutes') order by created_at limit 10 for update skip locked),
  taken as (update public.partner_operations o set sending_at = now() from picked where o.id = picked.id returning o.*, picked.sending_at is not null as again)
  select jsonb_build_object('send', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'kind', t.kind, 'code', t.code, 'amount_cents', t.amount_cents, 'attempt', t.attempts, 'retry', t.again,
      'due_on', (select q.due_on from public.credit_requests q where q.id = t.credit_request_id))) from taken t), '[]'),
    'check', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'ref', c.partner_ref)) from
      (select id, kind, partner_ref from public.partner_operations where provider = b ->> 'provider' and status = 'processing' and partner_ref is not null order by updated_at limit 20) c), '[]')) into r;
  return r;
end $$;

create function public.partner_operation_sent(p_body text, p_signature text) returns void language plpgsql security definer set search_path = '' as $$
declare b jsonb := private.partner_body(p_body, p_signature); o public.partner_operations;
begin
  select * into o from public.partner_operations where id = (b ->> 'operation_id')::uuid and provider = b ->> 'provider' for update;
  if o.id is null or coalesce(length(b ->> 'ref'), 0) not between 1 and 200 then perform private.fail('unknown_operation'); end if;
  if o.status = 'pending' and o.attempts = (b ->> 'attempt')::int then
    update public.partner_operations set status = 'processing', partner_ref = b ->> 'ref', pix_code = left(b ->> 'pix_code', 1000), updated_at = now() where id = o.id;
  end if;
end $$;
-- O parceiro recusou o pedido antes de criar qualquer cobrança ou transferência.
create function public.partner_operation_refused(p_body text, p_signature text) returns text language plpgsql security definer set search_path = '' as $$
declare b jsonb := private.partner_body(p_body, p_signature);
begin
  if not exists (select 1 from public.partner_operations where id = (b ->> 'operation_id')::uuid and provider = b ->> 'provider' and status = 'pending' and attempts = (b ->> 'attempt')::int) then return 'ignored'; end if;
  return private.apply_event(b ->> 'provider', b ->> 'event_id', (b ->> 'operation_id')::uuid, 'failed', (b ->> 'amount_cents')::bigint, null, b ->> 'detail');
end $$;
-- Guarda a vez da conferência, para a fila girar.
create function public.partner_operation_checked(p_body text, p_signature text) returns void language plpgsql security definer set search_path = '' as $$
declare b jsonb := private.partner_body(p_body, p_signature);
begin
  update public.partner_operations set updated_at = now() where id = (b ->> 'operation_id')::uuid and provider = b ->> 'provider' and status = 'processing';
end $$;

create or replace function public.simulate_partner(p_operation uuid, p_outcome text, p_amount_cents bigint default null) returns text language plpgsql security definer set search_path = '' as $$
declare o public.partner_operations;
begin
  select * into o from public.partner_operations where id = p_operation;
  if o.id is null or not coalesce(private.has_role('admin', 'finance') or (o.kind = 'deposit' and o.company_id in (select private.my_companies())), false) then raise exception 'forbidden' using errcode = '42501'; end if;
  if o.environment <> 'simulation' or o.provider <> 'simulador' or p_outcome not in ('succeeded', 'failed', 'returned') then perform private.fail('invalid_stage'); end if;
  if not private.has_role('admin', 'finance') then p_amount_cents := null; if o.status <> 'processing' or p_outcome <> 'succeeded' then perform private.fail('request_changed'); end if; end if;
  return private.apply_event(o.provider, 'sim-' || gen_random_uuid(), o.id, p_outcome, coalesce(p_amount_cents, o.amount_cents), 'SIMULADO-' || o.code || '-' || o.attempts, case when p_outcome <> 'succeeded' then 'Falha simulada.' end);
end $$;

CREATE OR REPLACE FUNCTION public.service_money(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services; fin boolean := private.has_role('admin', 'finance');
begin
  if not coalesce(private.can_see_service(p_id), false) then return null; end if;
  select * into s from public.services where id = p_id;
  return jsonb_build_object('stage', private.finance_stage(s), 'confirm_by', s.confirm_by, 'test', (select is_test from public.companies where id = s.company_id),
    'dispute', (select jsonb_build_object('reason', reason, 'at', opened_at, 'resolution', resolution, 'note', note) from public.service_disputes where service_id = s.id order by opened_at desc limit 1),
    'operation', (select jsonb_build_object('id', id, 'code', code, 'status', status, 'error', last_error, 'environment', environment, 'provider', provider, 'finance', coalesce(fin, false)) from public.partner_operations where service_id = s.id and kind = 'payout'));
end $function$;

create function public.set_test_partner(p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_on and not exists (select 1 from vault.decrypted_secrets where name = 'partner_webhook_key') then perform private.fail('partner_missing'); end if;
  update public.payment_settings set test_provider = case when p_on then 'asaas-teste' end, updated_at = now() where id;
end $$;

-- Corrige a tela de registro manual: a API recusa UPDATE sem WHERE.
CREATE OR REPLACE FUNCTION public.set_payment_settings(p_partner text, p_manual boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.require_admin();
  if p_manual and length(trim(coalesce(p_partner, ''))) not between 2 and 80 then perform private.fail('missing_partner'); end if;
  if p_manual and not exists (select 1 from public.contract_versions where audience = 'company' and published_at is not null) then perform private.fail('missing_terms'); end if;
  update public.payment_settings set partner_name = nullif(trim(p_partner), ''), manual_enabled = coalesce(p_manual, false), updated_at = now() where id;
end $function$;

-- Chama o site a cada minuto, só quando há operação esperando.
create function private.ping_partner() returns void language plpgsql security definer set search_path = '' as $$
declare u text;
begin
  if not exists (select 1 from public.partner_operations where provider = 'asaas-teste' and (status = 'pending' or status = 'processing' and created_at > now() - interval '35 days')) then return; end if;
  select decrypted_secret into u from vault.decrypted_secrets where name = 'partner_url';
  if u is not null then perform net.http_post(url := u, body := '{}'::jsonb, timeout_milliseconds := 25000); end if;
end $$;
select cron.schedule('mlog-parceiro', '* * * * *', 'select private.ping_partner()');

revoke execute on function private.route_test_operation(), private.partner_body(text, text), private.ping_partner() from public, anon, authenticated;
revoke execute on function public.claim_partner_operations(text, text), public.partner_operation_sent(text, text), public.partner_operation_checked(text, text), public.partner_operation_refused(text, text), public.set_test_partner(boolean), public.simulate_partner(uuid, text, bigint) from public, anon, authenticated;
grant execute on function public.claim_partner_operations(text, text), public.partner_operation_sent(text, text), public.partner_operation_checked(text, text), public.partner_operation_refused(text, text) to anon;
grant execute on function public.set_test_partner(boolean), public.simulate_partner(uuid, text, bigint) to authenticated;
