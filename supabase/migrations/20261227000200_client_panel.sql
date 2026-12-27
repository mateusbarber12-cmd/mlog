-- Painel da empresa: contato de cada pessoa, pedidos de crédito e resumo da tela inicial.

alter table public.profiles add column phone text check (phone ~ '^\d{10,11}$'), add column work_area text check (length(work_area) <= 40), add column job_title text check (length(job_title) <= 40),
  add column whatsapp_ok boolean not null default false, add column contact_confirmed_at timestamptz;

create function public.save_contact(p_name text, p_phone text, p_area text, p_job text, p_email_alerts boolean, p_whatsapp boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if auth.uid() is null or p_email_alerts is null or p_whatsapp is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if length(trim(coalesce(p_name, ''))) not between 3 and 120 then perform private.fail('invalid_name'); end if;
  if digits !~ '^[1-9]\d{9,10}$' then perform private.fail('invalid_phone'); end if;
  if length(trim(coalesce(p_area, ''))) not between 2 and 40 or length(trim(coalesce(p_job, ''))) not between 2 and 40 then perform private.fail('missing_job'); end if;
  update public.profiles set full_name = trim(p_name), phone = digits, work_area = trim(p_area), job_title = trim(p_job), email_alerts = p_email_alerts, whatsapp_ok = p_whatsapp, contact_confirmed_at = now() where id = auth.uid();
end $$;

-- A empresa pede, a equipe manda os dados de pagamento e o crédito só entra com o depósito conferido.
create type public.credit_request_status as enum ('open', 'waiting_payment', 'paid', 'cancelled');
create table public.credit_requests (
  id uuid primary key default gen_random_uuid(),
  code bigint generated always as identity unique,
  company_id uuid not null references public.companies (id) on delete cascade,
  amount_cents bigint not null check (amount_cents between 100 and 100000000000),
  due_on date not null,
  status public.credit_request_status not null default 'open',
  instructions text check (length(instructions) <= 1000),
  cancel_reason text check (length(cancel_reason) <= 200),
  transaction_id uuid references public.ledger_transactions (id),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.credit_requests (company_id, created_at desc);
create index on public.credit_requests (created_at) where status in ('open', 'waiting_payment');
create index on public.credit_requests (created_by);
create index on public.credit_requests (transaction_id);
alter table public.credit_requests enable row level security;
create policy finance_or_member on public.credit_requests for select to authenticated
  using ((select private.has_role('admin', 'finance')) or company_id in (select private.my_companies()));
revoke all on public.credit_requests from anon, authenticated;
grant select on public.credit_requests to authenticated;
grant select, insert, update, delete on public.credit_requests to service_role;
create trigger audit after insert or update or delete on public.credit_requests for each row execute function private.audit();

create function public.request_credit(p_amount_cents bigint, p_due_on date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare cid uuid; who text; rid uuid; today date := (now() at time zone 'America/Bahia')::date;
begin
  select c.id, coalesce(c.trade_name, c.legal_name) into cid, who from public.companies c where c.id in (select private.my_companies()) and c.status = 'approved' for update of c;
  if cid is null then perform private.fail('company_not_approved'); end if;
  if p_amount_cents is null or p_amount_cents not between 100 and 100000000000 then perform private.fail('invalid_amount'); end if;
  if p_due_on is null or p_due_on not between today and today + 30 then perform private.fail('invalid_due'); end if;
  if (select count(*) from public.credit_requests where company_id = cid and status in ('open', 'waiting_payment')) >= 5 then perform private.fail('too_many_requests'); end if;
  insert into public.credit_requests (company_id, amount_cents, due_on) values (cid, p_amount_cents, p_due_on) returning id into rid;
  insert into private.email_items (user_id, title, body, path, priority)
    select distinct user_id, 'Pedido de crédito', who || ', R$ ' || replace(to_char(p_amount_cents / 100.0, 'FM999999990.00'), '.', ','), '/admin/financeiro/pedidos', 1 from public.staff_roles where role in ('admin', 'finance');
  return rid;
end $$;

create function public.send_payment_instructions(p_id uuid, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.credit_requests;
begin
  perform private.require_finance();
  if length(trim(coalesce(p_text, ''))) not between 10 and 1000 then perform private.fail('missing_instructions'); end if;
  update public.credit_requests set instructions = trim(p_text), status = 'waiting_payment' where id = p_id and status in ('open', 'waiting_payment') returning * into r;
  if r.id is null then perform private.fail('request_changed'); end if;
  perform private.notify_company(r.company_id, null, 'Crédito: dados de pagamento prontos', 'Abra Finanças para ver como pagar o pedido nº ' || r.code || '.');
end $$;

create function public.settle_credit_request(p_id uuid, p_amount_cents bigint, p_paid_on date, p_reference text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.credit_requests; tid uuid;
begin
  perform private.require_finance();
  select * into r from public.credit_requests where id = p_id for update;
  if r.id is null or r.status not in ('open', 'waiting_payment') then perform private.fail('request_changed'); end if;
  if length(trim(coalesce(p_reference, ''))) not between 3 and 120 then perform private.fail('missing_reference'); end if;
  tid := public.record_deposit(r.company_id, p_amount_cents, p_paid_on, trim(p_reference), r.id);
  update public.credit_requests set status = 'paid', transaction_id = tid where id = p_id;
  perform private.notify_company(r.company_id, null, 'Crédito liberado', 'O depósito do pedido nº ' || r.code || ' foi conferido e já está no seu saldo.');
end $$;

create function public.cancel_credit_request(p_id uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.credit_requests; staff boolean := coalesce(private.has_role('admin', 'finance'), false);
begin
  select * into r from public.credit_requests where id = p_id and (staff or company_id in (select private.my_companies())) for update;
  if r.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if r.status not in ('open', 'waiting_payment') then perform private.fail('request_changed'); end if;
  if staff and length(trim(coalesce(p_reason, ''))) not between 5 and 200 then perform private.fail('missing_reason'); end if;
  update public.credit_requests set status = 'cancelled', cancel_reason = case when staff then trim(p_reason) end where id = p_id;
  if staff then perform private.notify_company(r.company_id, null, 'Crédito: pedido nº ' || r.code || ' cancelado', trim(p_reason)); end if;
end $$;

-- Tela inicial: o que espera a empresa e os próximos dias.
create function public.company_home() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare cid uuid; r jsonb;
begin
  select private.my_companies() into cid limit 1;
  if cid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select jsonb_build_object(
    'open', count(*) filter (where s.status not in ('awaiting_payment', 'paid', 'cancelled')),
    'running', count(*) filter (where s.status = 'in_progress'),
    'late', count(*) filter (where private.is_late(s)),
    'done_month', count(*) filter (where s.status in ('awaiting_payment', 'paid') and s.starts_at >= date_trunc('month', now() at time zone 'America/Bahia') at time zone 'America/Bahia'),
    'choose', coalesce(jsonb_agg(private.service_card(s) || jsonb_build_object('candidates', a.n) order by s.starts_at) filter (where s.status in ('available', 'negotiating') and a.n > 0 and s.starts_at > now()), '[]'),
    'confirm', coalesce(jsonb_agg(private.service_card(s) order by s.due_at) filter (where s.status = 'delivered'), '[]'),
    'next', coalesce(jsonb_agg(private.service_card(s) || jsonb_build_object('professional', p.full_name) order by s.starts_at) filter (where s.status not in ('delivered', 'awaiting_payment', 'paid', 'cancelled') and s.due_at >= now() and s.starts_at < now() + interval '14 days'), '[]'),
    'occurrences', (select count(*) from public.service_occurrences o join public.services v on v.id = o.service_id where v.company_id = cid and o.resolved_at is null)) into r
  from public.services s left join public.professionals p on p.id = s.professional_id
    cross join lateral (select count(*)::int n from public.service_applications x where x.service_id = s.id and x.status = 'applied') a
  where s.company_id = cid;
  return r;
end $$;

create or replace function private.email_notification() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into private.email_items (user_id, notification_id, title, body, path, due_at)
  values (new.user_id, new.id, new.title, new.body, case when new.service_id is not null then '/conta/servicos/' || new.service_id when new.title like 'Repasse%' then '/conta/extrato' when new.title like 'Crédito%' then '/conta/extrato/saldo' else '/conta' end, now() + interval '1 minute');
  return null;
end $$;

revoke execute on function public.save_contact, public.request_credit, public.send_payment_instructions, public.settle_credit_request, public.cancel_credit_request, public.company_home from public, anon;
grant execute on function public.save_contact, public.request_credit, public.send_payment_instructions, public.settle_credit_request, public.cancel_credit_request, public.company_home to authenticated;
