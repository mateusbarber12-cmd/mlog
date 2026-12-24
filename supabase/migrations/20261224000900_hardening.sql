-- Revisão de segurança: duas etapas para a equipe, escrita mínima, gestão da equipe e leitura da auditoria.

-- Um papel da equipe só vale com a segunda etapa do login (aal2). Vale para telas, funções e API.
create or replace function private.has_role(variadic roles public.staff_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2' and exists (
    select 1 from public.staff_roles r join public.profiles p on p.id = r.user_id
    where r.user_id = (select auth.uid()) and p.active and r.role = any (roles));
$$;

-- Escrita direta só onde a tela do administrador usa. O resto passa pelas funções validadas.
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('revoke references, trigger, truncate on public.%I from authenticated', t);
    if t not in ('regions', 'vehicle_types', 'service_modalities', 'document_types', 'minimum_rates', 'fee_rules', 'commercial_rules', 'contact_requests') then
      execute format('revoke insert, update, delete on public.%I from authenticated', t);
    end if;
  end loop;
end $$;
revoke insert, delete on public.contact_requests from authenticated;
alter default privileges in schema public revoke insert, update, delete, truncate, references, trigger on tables from authenticated;

-- Permissões declaradas aqui: projetos novos do Supabase podem não liberar tabelas sozinhos.
-- Leitura passa sempre pelas políticas de isolamento de cada tabela.
grant usage on schema public to anon, authenticated, service_role;
grant select on all tables in schema public to authenticated;
grant insert, update on public.regions, public.vehicle_types, public.service_modalities, public.document_types, public.commercial_rules to authenticated;
grant insert on public.minimum_rates, public.fee_rules to authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Equipe -----------------------------------------------------------------
create function private.require_admin() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(private.has_role('admin'), false) then raise exception 'forbidden' using errcode = '42501'; end if;
end $$;

create function public.list_staff() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name, 'email', u.email, 'role', r.role, 'me', p.id = auth.uid(),
      'two_steps', exists (select 1 from auth.mfa_factors f where f.user_id = p.id and f.status = 'verified'), 'last_sign_in', u.last_sign_in_at) order by p.full_name, u.email, r.role), '[]')
    from public.staff_roles r join public.profiles p on p.id = r.user_id join auth.users u on u.id = p.id);
end $$;

-- Dá um papel a uma conta já confirmada. Empresas e profissionais não entram na equipe com a mesma conta.
create function public.set_staff_role(p_email text, p_role public.staff_role) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  perform private.require_admin();
  select id into u from auth.users where lower(email) = lower(trim(p_email)) and email_confirmed_at is not null;
  if u is null then perform private.fail('user_not_found'); end if;
  if u = auth.uid() then perform private.fail('own_access'); end if;
  if exists (select 1 from public.company_members where user_id = u) or exists (select 1 from public.professionals where user_id = u) then perform private.fail('has_profile'); end if;
  delete from public.staff_roles where user_id = u and role <> p_role;
  insert into public.staff_roles (user_id, role) values (u, p_role) on conflict do nothing;
end $$;

create function public.remove_staff(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_user = auth.uid() then perform private.fail('own_access'); end if;
  delete from public.staff_roles where user_id = p_user;
  if not found then perform private.fail('user_not_found'); end if;
  delete from auth.sessions where user_id = p_user;
end $$;

-- Para quem trocou de celular: apaga a segunda etapa e as sessões. A pessoa configura de novo ao entrar.
create function public.reset_staff_two_steps(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_user = auth.uid() then perform private.fail('own_access'); end if;
  if not exists (select 1 from public.staff_roles where user_id = p_user) then perform private.fail('user_not_found'); end if;
  delete from auth.mfa_factors where user_id = p_user;
  delete from auth.sessions where user_id = p_user;
  insert into public.audit_log (actor_id, action, table_name, record_id) values (auth.uid(), 'reset', 'two_steps', p_user::text);
end $$;

-- Auditoria: quem, quando, o quê e só os campos que mudaram.
create function public.list_audit(p_table text default null, p_from date default null, p_to date default null, p_page integer default 1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'at', a.created_at, 'action', a.action, 'table', a.table_name, 'record', a.record_id, 'actor', nullif(p.full_name, ''),
      'changes', case when a.action = 'update' then (select jsonb_object_agg(n.key, jsonb_build_array(a.old_data -> n.key, n.value)) from jsonb_each(a.new_data) n where n.value is distinct from a.old_data -> n.key) end) order by a.id desc), '[]')
    from (select * from public.audit_log l where (p_table is null or l.table_name = p_table)
        and (p_from is null or l.created_at >= p_from::timestamp at time zone 'America/Bahia') and (p_to is null or l.created_at < (p_to + 1)::timestamp at time zone 'America/Bahia')
      order by l.id desc limit 51 offset (greatest(p_page, 1) - 1) * 50) a left join public.profiles p on p.id = a.actor_id);
end $$;

revoke execute on all functions in schema private from public;
do $$ declare f text; begin
  foreach f in array array['list_staff', 'set_staff_role', 'remove_staff', 'reset_staff_two_steps', 'list_audit'] loop
    execute format('revoke execute on function public.%I from public, anon', f);
    execute format('grant execute on function public.%I to authenticated', f);
  end loop;
end $$;
grant execute on all functions in schema public to service_role;
