-- Exclusão da conta pelo próprio dono, exigida pela Play Store e pela LGPD.
-- Em duas etapas: a primeira confere e libera a remoção dos arquivos; a segunda apaga os dados.
-- O que a lei manda guardar (serviços, movimentações e a identificação de quem participou) permanece.
create table public.account_deletions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.account_deletions enable row level security;
revoke all on public.account_deletions from anon, authenticated;

create function private.deleting_account() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.account_deletions where user_id = (select auth.uid()) and created_at > now() - interval '1 hour') $$;
create policy documents_delete on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and private.owns_folder(name) and private.deleting_account());

/** A auditoria continua imutável. A única exceção é apagar o conteúdo pessoal de uma conta excluída: quem, quando e o quê ficam. */
create function private.audit_immutable() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and current_setting('mlog.erasing', true) = 'on' and new.old_data is null and new.new_data is null
    and (new.id, new.actor_id, new.action, new.table_name, new.record_id, new.created_at) is not distinct from (old.id, old.actor_id, old.action, old.table_name, old.record_id, old.created_at) then return new; end if;
  raise exception 'Registro de % é imutável.', tg_table_name using errcode = 'P0001';
end $$;
drop trigger immutable_rows on public.audit_log;
create trigger immutable_rows before delete or update on public.audit_log for each row execute function private.audit_immutable();

/** Empresa que sai junto com a conta: só quando não há outra pessoa com acesso. */
create function private.sole_company(uid uuid) returns uuid language sql stable security definer set search_path = '' as $$
  select m.company_id from public.company_members m where m.user_id = uid and not exists (select 1 from public.company_members o where o.company_id = m.company_id and o.user_id <> uid) limit 1 $$;

create function private.check_deletion(uid uuid) returns void language plpgsql security definer set search_path = '' as $$
declare pid uuid; cid uuid := private.sole_company(uid);
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if exists (select 1 from public.staff_roles where user_id = uid) then perform private.fail('staff_account'); end if;
  select id into pid from public.professionals where user_id = uid for update;
  perform 1 from public.companies where id = cid for update;
  if exists (select 1 from public.services where (professional_id = pid or company_id = cid) and status not in ('awaiting_payment', 'paid', 'cancelled')) then perform private.fail('open_services'); end if;
  if exists (select 1 from public.ledger_accounts a join public.ledger_entries e on e.account_id = a.id where a.professional_id = pid or a.company_id = cid
    group by a.id having sum(case when e.direction = 'credit' then e.amount_cents else -e.amount_cents end) <> 0) then perform private.fail('open_balance'); end if;
end $$;

create function private.account_files(uid uuid) returns setof text language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o where o.bucket_id = 'documents' and (
    o.name like 'professional/' || (select id from public.professionals where user_id = uid) || '/%' or o.name like 'company/' || private.sole_company(uid) || '/%') $$;

/** Etapa 1: confere pendências e devolve os arquivos que o aplicativo precisa remover. */
create function public.start_account_deletion() returns text[] language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  perform private.check_deletion(uid);
  insert into public.account_deletions (user_id) values (uid) on conflict (user_id) do update set created_at = now();
  -- Se a pessoa parar no meio, o cadastro volta para análise, porque os documentos já podem ter saído.
  update public.professionals set status = 'pending' where user_id = uid and status = 'approved';
  return (select coalesce(array_agg(f), '{}') from private.account_files(uid) f);
end $$;

/** Etapa 2: apaga os dados pessoais e o acesso. */
create function public.finish_account_deletion() returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); pid uuid; cid uuid; mail text; ids text[]; keep_pro boolean; keep_co boolean;
begin
  if not private.deleting_account() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform private.check_deletion(uid);
  if exists (select 1 from private.account_files(uid)) then perform private.fail('files_left'); end if;
  select id into pid from public.professionals where user_id = uid;
  cid := private.sole_company(uid);
  select lower(email) into mail from auth.users where id = uid and email_confirmed_at is not null;
  keep_pro := exists (select 1 from public.services where professional_id = pid) or exists (select 1 from public.ledger_entries e join public.ledger_accounts a on a.id = e.account_id where a.professional_id = pid);
  keep_co := exists (select 1 from public.services where company_id = cid) or exists (select 1 from public.ledger_entries e join public.ledger_accounts a on a.id = e.account_id where a.company_id = cid) or exists (select 1 from public.company_contracts where company_id = cid);
  select array_agg(x) into ids from (
    select uid::text x union select pid::text union select cid::text
    union select id::text from public.professional_documents where professional_id = pid union select id::text from public.payment_accounts where professional_id = pid
    union select id::text from public.vehicles where owner_professional_id = pid or owner_company_id = cid
    union select d.id::text from public.vehicle_documents d join public.vehicles v on v.id = d.vehicle_id where v.owner_professional_id = pid or v.owner_company_id = cid) i where x is not null;

  delete from public.contact_requests where lower(email) = mail;
  delete from public.professional_documents where professional_id = pid;
  delete from public.professional_regions where professional_id = pid;
  delete from public.payment_accounts a where professional_id = pid and not exists (select 1 from public.payments where payment_account_id = a.id);
  update public.payment_accounts set active = false where professional_id = pid and active;
  delete from public.vehicle_documents d using public.vehicles v where v.id = d.vehicle_id and (v.owner_professional_id = pid or v.owner_company_id = cid);
  delete from public.vehicles v where (owner_professional_id = pid or owner_company_id = cid) and not exists (select 1 from public.services where vehicle_id = v.id);
  update public.vehicles set active = false where (owner_professional_id = pid or owner_company_id = cid) and active;
  update public.services set created_by = null where created_by = uid;
  update public.service_occurrences set created_by = null where created_by = uid;
  update public.service_proofs set created_by = null where created_by = uid;
  update public.service_reviews set created_by = null where created_by = uid;

  if keep_pro then
    update public.professionals set user_id = null, phone = null, email = null, city = null, state = null, cnh_number = null, cnh_category = null, cnh_expires_on = null, rntrc = null, notes = null,
      status = 'suspended', review_note = 'Conta excluída a pedido da pessoa' where id = pid;
  else
    delete from public.service_applications where professional_id = pid;
    delete from public.ledger_accounts where professional_id = pid;
    delete from public.professionals where id = pid;
  end if;
  delete from public.company_members where user_id = uid;
  if keep_co then
    update public.companies set contact_name = null, phone = null, email = null, notes = null, credit_limit_cents = 0, status = 'suspended', review_note = 'Conta excluída a pedido da empresa' where id = cid;
  else
    delete from public.fee_rules where company_id = cid;
    delete from public.commercial_rules where company_id = cid;
    delete from public.ledger_accounts where company_id = cid;
    delete from public.companies where id = cid;
  end if;
  delete from auth.users where id = uid;

  perform set_config('mlog.erasing', 'on', true);
  update public.audit_log set old_data = null, new_data = null
    where (record_id = any (ids) or old_data ->> 'user_id' = uid::text or new_data ->> 'user_id' = uid::text) and (old_data is not null or new_data is not null);
  perform set_config('mlog.erasing', 'off', true);
  insert into public.audit_log (action, table_name, record_id) values ('erase', 'accounts', coalesce(pid, cid, uid)::text);
end $$;

revoke execute on all functions in schema private from public;
grant execute on function private.deleting_account() to authenticated;
revoke execute on function public.start_account_deletion(), public.finish_account_deletion() from public, anon;
grant execute on function public.start_account_deletion(), public.finish_account_deletion() to authenticated;
