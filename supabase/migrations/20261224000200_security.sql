-- Permissões, isolamento por empresa, imutabilidade e auditoria.

-- Funções de apoio: SECURITY DEFINER para não recursar nas políticas.
create function private.has_role(variadic roles public.staff_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.staff_roles r join public.profiles p on p.id = r.user_id
    where r.user_id = (select auth.uid()) and p.active and r.role = any (roles));
$$;
create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role('admin', 'operations', 'finance');
$$;
create function private.my_companies() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.company_id from public.company_members m join public.profiles p on p.id = m.user_id
  where m.user_id = (select auth.uid()) and p.active;
$$;
create function private.my_professional() returns uuid
language sql stable security definer set search_path = '' as $$
  select f.id from public.professionals f join public.profiles p on p.id = f.user_id
  where f.user_id = (select auth.uid()) and p.active;
$$;

-- Serviços que o usuário pode ver por ser parte deles.
create function private.can_see_service(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_staff() or exists (
    select 1 from public.services s where s.id = sid
      and (s.company_id in (select private.my_companies()) or s.professional_id = private.my_professional()));
$$;

-- Perfil criado junto com o usuário. O papel nunca vem do cadastro.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Ninguém sem login acessa tabela alguma.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke truncate on all tables in schema public from authenticated, service_role;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from public, anon;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Acesso
create policy own_or_staff on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_staff()));
create policy admin_updates on public.profiles for update to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));
create policy own_or_admin on public.staff_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select private.has_role('admin')));
create policy admin_writes on public.staff_roles for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

-- Configuração: todos leem listas, só administrador altera.
do $$ declare t text; begin
  foreach t in array array['regions', 'vehicle_types', 'service_modalities'] loop
    execute format('create policy signed_in_reads on public.%I for select to authenticated using (true)', t);
  end loop;
  foreach t in array array['regions', 'vehicle_types', 'service_modalities', 'minimum_rates', 'fee_rules', 'commercial_rules'] loop
    execute format('create policy admin_writes on public.%I for all to authenticated
      using ((select private.has_role(''admin''))) with check ((select private.has_role(''admin'')))', t);
  end loop;
end $$;
-- Valores de taxa e piso não são editados: encerra-se a regra e cria-se outra.
revoke update, delete on public.fee_rules, public.minimum_rates from authenticated;
grant update (active, valid_to) on public.fee_rules to authenticated;
grant update (valid_to) on public.minimum_rates to authenticated;
revoke delete on public.regions, public.vehicle_types, public.service_modalities, public.commercial_rules from authenticated;
create policy default_own_or_staff on public.commercial_rules for select to authenticated
  using (company_id is null or (select private.is_staff()) or company_id in (select private.my_companies()));
create policy staff_reads on public.minimum_rates for select to authenticated
  using ((select private.is_staff()));
create policy staff_or_own_company on public.fee_rules for select to authenticated
  using ((select private.is_staff()) or company_id in (select private.my_companies())
    or contract_id in (select c.id from public.company_contracts c where c.company_id in (select private.my_companies())));

-- Empresas
create policy staff_or_member on public.companies for select to authenticated
  using ((select private.is_staff()) or id in (select private.my_companies()));
create policy staff_or_member on public.company_members for select to authenticated
  using ((select private.is_staff()) or company_id in (select private.my_companies()));
create policy staff_or_member on public.company_contracts for select to authenticated
  using ((select private.is_staff()) or company_id in (select private.my_companies()));

-- Profissionais. Financeiro não precisa de documentos nem operação de conta bancária.
create policy staff_or_self on public.professionals for select to authenticated
  using ((select private.is_staff()) or id = (select private.my_professional()));
create policy ops_or_self on public.professional_documents for select to authenticated
  using ((select private.has_role('admin', 'operations')) or professional_id = (select private.my_professional()));
create policy finance_or_self on public.payment_accounts for select to authenticated
  using ((select private.has_role('finance')) or professional_id = (select private.my_professional()));
create policy staff_or_self on public.professional_regions for select to authenticated
  using ((select private.is_staff()) or professional_id = (select private.my_professional()));
create policy staff_or_self on public.professional_vehicles for select to authenticated
  using ((select private.is_staff()) or professional_id = (select private.my_professional()));
create policy staff_or_owner on public.vehicles for select to authenticated
  using ((select private.is_staff()) or owner_professional_id = (select private.my_professional())
    or owner_company_id in (select private.my_companies()));
create policy staff_or_owner on public.vehicle_documents for select to authenticated
  using ((select private.has_role('admin', 'operations')) or exists (
    select 1 from public.vehicles v where v.id = vehicle_id
      and (v.owner_professional_id = (select private.my_professional())
        or v.owner_company_id in (select private.my_companies()))));

-- Equipe de cadastro escreve nos cadastros.
do $$ declare t text; begin
  foreach t in array array['companies', 'company_members', 'company_contracts', 'professionals',
    'professional_documents', 'professional_regions', 'professional_vehicles', 'vehicles', 'vehicle_documents'] loop
    execute format('create policy ops_insert on public.%I for insert to authenticated
      with check ((select private.has_role(''admin'', ''operations'')))', t);
    execute format('create policy ops_update on public.%I for update to authenticated
      using ((select private.has_role(''admin'', ''operations'')))
      with check ((select private.has_role(''admin'', ''operations'')))', t);
  end loop;
end $$;

-- Serviços: leitura por parte envolvida. A escrita entra na entrega 4, só por
-- funções que validam cada mudança de status; por isso não há política de escrita.
create policy parties_read on public.services for select to authenticated
  using ((select private.is_staff()) or company_id in (select private.my_companies())
    or professional_id = (select private.my_professional()));
create policy parties_read on public.service_applications for select to authenticated
  using ((select private.is_staff()) or professional_id = (select private.my_professional())
    or exists (select 1 from public.services s where s.id = service_id
      and s.company_id in (select private.my_companies())));
do $$ declare t text; begin
  foreach t in array array['service_status_history', 'service_occurrences', 'service_proofs',
    'service_compliance', 'service_reviews'] loop
    execute format('create policy parties_read on public.%I for select to authenticated
      using (private.can_see_service(service_id))', t);
  end loop;
end $$;

-- Financeiro: escrita só por funções (entrega 5). O profissional não vê a taxa.
create policy finance_or_company on public.service_financials for select to authenticated
  using ((select private.has_role('admin', 'finance')) or exists (
    select 1 from public.services s where s.id = service_id and s.company_id in (select private.my_companies())));
create policy finance_or_owner on public.ledger_accounts for select to authenticated
  using ((select private.has_role('admin', 'finance')) or company_id in (select private.my_companies())
    or professional_id = (select private.my_professional()));
create policy finance_or_owner on public.ledger_entries for select to authenticated
  using ((select private.has_role('admin', 'finance')) or account_id in (
    select a.id from public.ledger_accounts a where a.company_id in (select private.my_companies())
      or a.professional_id = (select private.my_professional())));
create policy finance_or_owner on public.ledger_transactions for select to authenticated
  using ((select private.has_role('admin', 'finance')) or id in (
    select e.transaction_id from public.ledger_entries e));
do $$ declare t text; begin
  foreach t in array array['payments', 'reconciliations', 'reconciliation_items'] loop
    execute format('create policy finance_reads on public.%I for select to authenticated
      using ((select private.has_role(''admin'', ''finance'')))', t);
  end loop;
end $$;

-- Site, avisos e auditoria
create policy staff_reads on public.contact_requests for select to authenticated
  using ((select private.has_role('admin', 'operations')));
create policy staff_updates on public.contact_requests for update to authenticated
  using ((select private.has_role('admin', 'operations')))
  with check ((select private.has_role('admin', 'operations')));
revoke update on public.contact_requests from authenticated;
grant update (status) on public.contact_requests to authenticated;
create policy own on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy admin_reads on public.audit_log for select to authenticated
  using ((select private.has_role('admin')));

-- Registros que só aceitam inclusão, inclusive para a chave de serviço.
create function private.block_change() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Registro de % é imutável. Use um estorno.', tg_table_name using errcode = 'P0001';
end $$;
do $$ declare t text; begin
  foreach t in array array['ledger_transactions', 'ledger_entries', 'service_financials',
    'service_status_history', 'audit_log'] loop
    execute format('create trigger immutable_rows before update or delete on public.%I
      for each row execute function private.block_change()', t);
    execute format('create trigger immutable_table before truncate on public.%I
      for each statement execute function private.block_change()', t);
  end loop;
end $$;

-- Débitos iguais a créditos, conferidos no fim da transação do banco.
create function private.check_balance(tid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare d bigint; c bigint;
begin
  select coalesce(sum(amount_cents) filter (where direction = 'debit'), 0),
         coalesce(sum(amount_cents) filter (where direction = 'credit'), 0)
    into d, c from public.ledger_entries where transaction_id = tid;
  if d <> c or d = 0 then
    raise exception 'Lançamento % desequilibrado: débito %, crédito %', tid, d, c;
  end if;
end $$;
create function private.balance_from_entry() returns trigger
language plpgsql security definer set search_path = '' as $$
begin perform private.check_balance(new.transaction_id); return null; end $$;
create function private.balance_from_transaction() returns trigger
language plpgsql security definer set search_path = '' as $$
begin perform private.check_balance(new.id); return null; end $$;
create constraint trigger balanced after insert on public.ledger_entries
  deferrable initially deferred for each row execute function private.balance_from_entry();
create constraint trigger balanced after insert on public.ledger_transactions
  deferrable initially deferred for each row execute function private.balance_from_transaction();

-- Auditoria. Dados bancários nunca são copiados para o registro.
create function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare o jsonb; n jsonb;
begin
  if tg_op <> 'INSERT' then o := to_jsonb(old) - 'details_encrypted'; end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new) - 'details_encrypted'; end if;
  insert into public.audit_log (actor_id, action, table_name, record_id, old_data, new_data)
  values (auth.uid(), lower(tg_op), tg_table_name,
    coalesce(n ->> 'id', o ->> 'id', n ->> 'user_id', o ->> 'user_id'), o, n);
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['profiles', 'staff_roles', 'companies', 'company_members', 'company_contracts',
    'professionals', 'professional_documents', 'payment_accounts', 'vehicles', 'vehicle_documents',
    'service_modalities', 'vehicle_types', 'regions', 'minimum_rates', 'fee_rules', 'commercial_rules', 'services', 'service_occurrences', 'payments',
    'reconciliation_items'] loop
    execute format('create trigger audit after insert or update or delete on public.%I
      for each row execute function private.audit()', t);
  end loop;
end $$;

-- Formulário do site: única entrada pública, com limite por e-mail e geral.
create function public.submit_contact_request(
  p_kind public.contact_kind, p_name text, p_email text, p_phone text,
  p_company_name text default null, p_city text default null, p_message text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.contact_requests
      where lower(email) = lower(trim(p_email)) and created_at > now() - interval '1 hour') >= 3
  or (select count(*) from public.contact_requests where created_at > now() - interval '1 minute') >= 60 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.contact_requests (kind, name, email, phone, company_name, city, message)
  values (p_kind, trim(p_name), lower(trim(p_email)), p_phone, nullif(trim(p_company_name), ''),
    nullif(trim(p_city), ''), nullif(trim(p_message), ''));
end $$;
revoke execute on function public.submit_contact_request from public;
grant execute on function public.submit_contact_request to anon, authenticated;

revoke execute on all functions in schema private from public;
grant execute on function private.has_role, private.is_staff, private.my_companies,
  private.my_professional, private.can_see_service to authenticated;
