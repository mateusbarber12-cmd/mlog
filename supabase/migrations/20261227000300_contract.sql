-- Contrato entre a Mlog e a empresa: versões publicadas não mudam, e o aceite guarda quem, quando e qual texto.
create table public.contract_versions (
  id uuid primary key default gen_random_uuid(),
  number integer unique,
  title text not null check (length(trim(title)) between 5 and 150),
  body text not null check (length(trim(body)) between 200 and 60000),
  published_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  check ((number is null) = (published_at is null))
);
create unique index one_contract_draft on public.contract_versions ((true)) where published_at is null;
create index on public.contract_versions (created_by);
create table public.contract_acceptances (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.contract_versions (id),
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null default auth.uid(),
  company_name text not null, company_cnpj text not null, signer_name text not null, signer_role text not null, signer_email text not null,
  body_hash text not null,
  accepted_at timestamptz not null default now(),
  unique (version_id, company_id)
);
create index on public.contract_acceptances (company_id, accepted_at desc);
create index on public.contract_acceptances (user_id);
alter table public.contract_versions enable row level security;
alter table public.contract_acceptances enable row level security;
create policy admin_or_published on public.contract_versions for select to authenticated using (published_at is not null or (select private.has_role('admin')));
create policy staff_or_member on public.contract_acceptances for select to authenticated using ((select private.is_staff()) or company_id in (select private.my_companies()));
revoke all on public.contract_versions, public.contract_acceptances from anon, authenticated;
grant select on public.contract_versions, public.contract_acceptances to authenticated;
grant select, insert, update, delete on public.contract_versions, public.contract_acceptances to service_role;

create function private.keep_contract() returns trigger language plpgsql set search_path = '' as $$
begin
  -- A exclusão de uma conta só desliga o vínculo com a pessoa; o texto e o aceite ficam.
  if tg_op = 'UPDATE' and tg_table_name = 'contract_acceptances' then
    if to_jsonb(new) - 'user_id' = to_jsonb(old) - 'user_id' and new.user_id is null then return new; end if;
  elsif tg_op = 'UPDATE' then
    if old.published_at is null or (to_jsonb(new) - 'created_by' = to_jsonb(old) - 'created_by' and new.created_by is null) then return new; end if;
  end if;
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;
  raise exception 'Contrato publicado e aceite não mudam.' using errcode = 'P0001';
end $$;
create trigger keep before update or delete on public.contract_versions for each row execute function private.keep_contract();
create trigger keep before update or delete on public.contract_acceptances for each row execute function private.keep_contract();
create trigger audit after insert or update on public.contract_versions for each row execute function private.audit();
create trigger audit after insert on public.contract_acceptances for each row execute function private.audit();

create function private.current_contract() returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.contract_versions where published_at is not null order by number desc limit 1 $$;
create function private.contract_pending(cid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select private.current_contract() is not null and not exists (select 1 from public.contract_acceptances where company_id = cid and version_id = private.current_contract()) $$;

create function public.save_contract_draft(p_title text, p_body text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if length(trim(coalesce(p_title, ''))) not between 5 and 150 or length(trim(coalesce(p_body, ''))) not between 200 and 60000 then perform private.fail('invalid_contract'); end if;
  update public.contract_versions set title = trim(p_title), body = trim(p_body) where published_at is null;
  if not found then insert into public.contract_versions (title, body) values (trim(p_title), trim(p_body)); end if;
end $$;

create function public.publish_contract() returns integer language plpgsql security definer set search_path = '' as $$
declare v public.contract_versions; n integer; c record;
begin
  perform private.require_admin();
  select * into v from public.contract_versions where published_at is null for update;
  if v.id is null then perform private.fail('no_draft'); end if;
  if v.body like '%[%' or v.title like '%[%' then perform private.fail('contract_blanks'); end if;
  select coalesce(max(number), 0) + 1 into n from public.contract_versions;
  update public.contract_versions set number = n, published_at = now() where id = v.id;
  for c in select id from public.companies where status = 'approved' loop
    perform private.notify_company(c.id, null, 'Contrato da Mlog para aceitar', 'Leia e aceite para continuar publicando serviços.');
  end loop;
  return n;
end $$;

create function public.accept_contract(p_version uuid, p_name text, p_role text) returns void language plpgsql security definer set search_path = '' as $$
declare v public.contract_versions; c public.companies; mail text;
begin
  select * into c from public.companies where id in (select private.my_companies()) and status = 'approved' limit 1;
  if c.id is null then perform private.fail('company_not_approved'); end if;
  if length(trim(coalesce(p_name, ''))) not between 5 and 120 or length(trim(coalesce(p_role, ''))) not between 2 and 60 then perform private.fail('invalid_signer'); end if;
  select * into v from public.contract_versions where id = p_version;
  if v.id is null or v.id is distinct from private.current_contract() then perform private.fail('contract_changed'); end if;
  select email into mail from auth.users where id = auth.uid();
  insert into public.contract_acceptances (version_id, company_id, company_name, company_cnpj, signer_name, signer_role, signer_email, body_hash)
    values (v.id, c.id, c.legal_name, c.cnpj, trim(p_name), trim(p_role), mail, encode(sha256(convert_to(v.title || E'\n' || v.body, 'UTF8')), 'hex')) on conflict (version_id, company_id) do nothing;
end $$;

-- Depois que houver contrato publicado, a empresa só publica serviços com o aceite em dia.
create function private.require_contract() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.company_id in (select private.my_companies()) and private.contract_pending(new.company_id) then perform private.fail('contract_pending'); end if;
  return new;
end $$;
create trigger require_contract before insert on public.services for each row execute function private.require_contract();

create or replace function private.email_notification() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into private.email_items (user_id, notification_id, title, body, path, due_at)
  values (new.user_id, new.id, new.title, new.body, case when new.service_id is not null then '/conta/servicos/' || new.service_id when new.title like 'Repasse%' then '/conta/extrato' when new.title like 'Crédito%' then '/conta/extrato/saldo'
    when new.title like 'Contrato%' then '/conta/contrato' else '/conta' end, now() + interval '1 minute');
  return null;
end $$;

revoke execute on all functions in schema private from public;
revoke execute on function public.save_contract_draft, public.publish_contract, public.accept_contract from public, anon;
grant execute on function public.save_contract_draft, public.publish_contract, public.accept_contract to authenticated;
