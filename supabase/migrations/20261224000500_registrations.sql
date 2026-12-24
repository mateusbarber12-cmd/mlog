-- Cadastros de empresas e profissionais: envio, análise, documentos e conta.

create function private.valid_cpf(v text) returns boolean language plpgsql immutable set search_path = '' as $$
declare s int; d int;
begin
  if v is null or v !~ '^[0-9]{11}$' or v ~ '^(.)\1{10}$' then return false; end if;
  for n in 9..10 loop
    select sum(substr(v, i, 1)::int * (n + 2 - i)) into s from generate_series(1, n) i;
    d := (s * 10) % 11 % 10;
    if d <> substr(v, n + 1, 1)::int then return false; end if;
  end loop;
  return true;
end $$;
-- Aceita o formato numérico e o alfanumérico (valor = código ASCII - 48).
create function private.valid_cnpj(v text) returns boolean language plpgsql immutable set search_path = '' as $$
declare s int; d int;
begin
  if v is null or v !~ '^[A-Z0-9]{12}[0-9]{2}$' or v ~ '^(.)\1{13}$' then return false; end if;
  for n in 12..13 loop
    select sum((ascii(substr(v, i, 1)) - 48) * (2 + (n - i) % 8)) into s from generate_series(1, n) i;
    d := case when s % 11 < 2 then 0 else 11 - s % 11 end;
    if d <> substr(v, n + 1, 1)::int then return false; end if;
  end loop;
  return true;
end $$;
create function private.fail(code text) returns void language plpgsql set search_path = '' as $$
begin raise exception '%', code using errcode = 'P0001'; end $$;
create function private.is_ops() returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_role('admin', 'operations') $$;
create function private.require_ops() returns void language plpgsql stable security definer set search_path = '' as $$
begin if not private.is_ops() then raise exception 'forbidden' using errcode = '42501'; end if; end $$;

-- Quem se cadastra é o próprio usuário ativo, sem outro perfil.
create function private.require_new_user() returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  perform 1 from public.profiles where id = u and active for update;
  if not found then raise exception 'forbidden' using errcode = '42501'; end if;
  if exists (select 1 from public.staff_roles where user_id = u) or exists (select 1 from public.company_members where user_id = u)
    or exists (select 1 from public.professionals where user_id = u) then perform private.fail('already_registered'); end if;
  return u;
end $$;

-- Cria (id nulo) ou corrige. O dono só corrige enquanto não foi aprovado; ao corrigir, volta para análise.
create function public.save_company(p_id uuid, d jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare u uuid; cid uuid := p_id; cur public.registration_status; staff boolean := private.is_ops(); k text;
begin
  if p_id is null and not staff then u := private.require_new_user(); end if;
  if p_id is not null and not staff then
    if p_id not in (select private.my_companies()) then raise exception 'forbidden' using errcode = '42501'; end if;
    select status into cur from public.companies where id = p_id for update;
    if cur not in ('pending', 'rejected') then perform private.fail('locked'); end if;
  end if;
  foreach k in array array['legal_name', 'contact_name', 'phone', 'email', 'postal_code', 'street', 'street_number', 'district', 'city', 'state'] loop
    if nullif(trim(d ->> k), '') is null then perform private.fail('missing_' || k); end if;
  end loop;
  if exists (select 1 from jsonb_each_text(d) where length(value) > 200) then perform private.fail('too_long'); end if;
  if not private.valid_cnpj(d ->> 'cnpj') then perform private.fail('invalid_cnpj'); end if;
  if exists (select 1 from public.companies where cnpj = d ->> 'cnpj' and id is distinct from p_id) then perform private.fail('cnpj_taken'); end if;
  if cid is null then
    insert into public.companies (legal_name, cnpj) values (trim(d ->> 'legal_name'), d ->> 'cnpj') returning id into cid;
    if u is not null then insert into public.company_members (company_id, user_id, is_owner) values (cid, u, true); end if;
  end if;
  update public.companies set legal_name = trim(d ->> 'legal_name'), trade_name = nullif(trim(d ->> 'trade_name'), ''),
    cnpj = d ->> 'cnpj', contact_name = trim(d ->> 'contact_name'), phone = d ->> 'phone', email = lower(trim(d ->> 'email')),
    postal_code = d ->> 'postal_code', street = trim(d ->> 'street'), street_number = trim(d ->> 'street_number'),
    address_extra = nullif(trim(d ->> 'address_extra'), ''), district = trim(d ->> 'district'), city = trim(d ->> 'city'),
    state = upper(d ->> 'state'), status = case when staff then status else 'pending' end
  where id = cid;
  if not found then perform private.fail('not_found'); end if;
  return cid;
end $$;

create function public.save_professional(p_id uuid, d jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare u uuid; pid uuid := p_id; cur public.registration_status; staff boolean := private.is_ops(); k text;
  ks public.professional_kind[] := (select array_agg(x::public.professional_kind) from jsonb_array_elements_text(d -> 'kinds') x);
begin
  if p_id is null and not staff then u := private.require_new_user(); end if;
  if p_id is not null and not staff then
    if p_id is distinct from private.my_professional() then raise exception 'forbidden' using errcode = '42501'; end if;
    select status into cur from public.professionals where id = p_id for update;
    if cur not in ('pending', 'rejected') then perform private.fail('locked'); end if;
  end if;
  foreach k in array array['full_name', 'phone', 'email', 'city', 'state'] loop
    if nullif(trim(d ->> k), '') is null then perform private.fail('missing_' || k); end if;
  end loop;
  if ks is null then perform private.fail('missing_kinds'); end if;
  if exists (select 1 from jsonb_each_text(d) where length(value) > 200) then perform private.fail('too_long'); end if;
  if not private.valid_cpf(d ->> 'cpf') then perform private.fail('invalid_cpf'); end if;
  if nullif(d ->> 'business_cnpj', '') is not null and not private.valid_cnpj(d ->> 'business_cnpj') then perform private.fail('invalid_cnpj'); end if;
  if 'driver' = any (ks) and (coalesce(d ->> 'cnh_number', '') !~ '^[0-9]{11}$'
      or coalesce(d ->> 'cnh_category', '') !~ '^(A|B|C|D|E|AB|AC|AD|AE)$' or nullif(d ->> 'cnh_expires_on', '') is null) then
    perform private.fail('invalid_cnh');
  end if;
  if exists (select 1 from public.professionals where cpf = d ->> 'cpf' and id is distinct from p_id) then perform private.fail('cpf_taken'); end if;
  if pid is null then
    insert into public.professionals (user_id, kinds, full_name, cpf) values (u, ks, trim(d ->> 'full_name'), d ->> 'cpf') returning id into pid;
  end if;
  update public.professionals set kinds = ks, full_name = trim(d ->> 'full_name'), cpf = d ->> 'cpf', phone = d ->> 'phone',
    email = lower(trim(d ->> 'email')), city = trim(d ->> 'city'), state = upper(d ->> 'state'),
    business_cnpj = nullif(d ->> 'business_cnpj', ''), rntrc = nullif(trim(d ->> 'rntrc'), ''),
    cnh_number = case when 'driver' = any (ks) then d ->> 'cnh_number' end,
    cnh_category = case when 'driver' = any (ks) then d ->> 'cnh_category' end,
    cnh_expires_on = case when 'driver' = any (ks) then (d ->> 'cnh_expires_on')::date end,
    status = case when staff then status else 'pending' end
  where id = pid;
  if not found then perform private.fail('not_found'); end if;
  return pid;
end $$;

create function private.today() returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Bahia')::date $$;

-- O que falta para aprovar. O documento mais recente de cada tipo é o que vale.
create function public.professional_pending(p_id uuid) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare p public.professionals; r text[];
begin
  if not private.is_staff() and p_id is distinct from private.my_professional() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into strict p from public.professionals where id = p_id;
  select coalesce(array_agg(t.name || case when x.id is null then ': falta enviar' when x.status = 'pending' then ': em análise'
      when x.status = 'rejected' then ': recusado, envie outro' else ': vencido' end order by t.id), '{}') into r
  from public.document_types t left join lateral (select * from public.professional_documents pd
    where pd.professional_id = p.id and pd.document_type_id = t.id order by pd.created_at desc, pd.id limit 1) x on true
  where t.active and t.required and t.kinds && p.kinds
    and (x.id is null or x.status <> 'approved' or x.expires_on < private.today());
  if 'driver' = any (p.kinds) and p.cnh_expires_on < private.today() then r := r || 'CNH vencida nos dados do cadastro'::text; end if;
  if p.business_cnpj is null then r := r || 'CNPJ ou MEI não informado'::text; end if;
  if not exists (select 1 from public.professional_regions where professional_id = p.id) then r := r || 'Nenhuma cidade de atendimento escolhida'::text; end if;
  if not exists (select 1 from public.payment_accounts where professional_id = p.id and active) then r := r || 'Conta para recebimento não informada'::text; end if;
  return r;
end $$;

create function private.check_review(cur public.registration_status, nxt public.registration_status, note text) returns void
language plpgsql set search_path = '' as $$
begin
  if not ((cur = 'pending' and nxt in ('approved', 'rejected')) or (cur = 'approved' and nxt = 'suspended')
    or (cur = 'suspended' and nxt = 'approved') or (cur = 'rejected' and nxt = 'pending')) then perform private.fail('invalid_stage'); end if;
  if nxt in ('rejected', 'suspended') and length(trim(coalesce(note, ''))) < 5 then perform private.fail('missing_reason'); end if;
end $$;
create function public.review_company(p_id uuid, p_status public.registration_status, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.companies;
begin
  perform private.require_ops();
  select * into strict c from public.companies where id = p_id for update;
  perform private.check_review(c.status, p_status, p_note);
  update public.companies set status = p_status, review_note = nullif(trim(p_note), '') where id = p_id;
end $$;
create function public.review_professional(p_id uuid, p_status public.registration_status, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.professionals;
begin
  perform private.require_ops();
  select * into strict c from public.professionals where id = p_id for update;
  perform private.check_review(c.status, p_status, p_note);
  if p_status = 'approved' and cardinality(public.professional_pending(p_id)) > 0 then perform private.fail('has_pending'); end if;
  update public.professionals set status = p_status, review_note = nullif(trim(p_note), '') where id = p_id;
end $$;

create function public.set_credit_limit(p_company uuid, p_cents bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_finance();
  update public.companies set credit_limit_cents = p_cents where id = p_company;
end $$;

-- Dá acesso a quem já criou conta. Usado quando a equipe fez o cadastro.
create function public.link_account(p_email text, p_company uuid, p_professional uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  perform private.require_ops();
  if num_nonnulls(p_company, p_professional) <> 1 then perform private.fail('not_found'); end if;
  select id into u from auth.users where email = lower(trim(p_email)) and email_confirmed_at is not null;
  if u is null then perform private.fail('user_not_found'); end if;
  if exists (select 1 from public.staff_roles where user_id = u) or exists (select 1 from public.company_members where user_id = u)
    or exists (select 1 from public.professionals where user_id = u) then perform private.fail('already_registered'); end if;
  if p_company is not null then insert into public.company_members (company_id, user_id) values (p_company, u);
  else
    update public.professionals set user_id = u where id = p_professional and user_id is null;
    if not found then perform private.fail('already_linked'); end if;
  end if;
end $$;

-- Regiões, veículos e documentos: o próprio dono ou a operação.
create function private.require_professional(p uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p is null or not (private.is_ops() or p is not distinct from private.my_professional()) then raise exception 'forbidden' using errcode = '42501'; end if;
end $$;
create function public.set_regions(p_professional uuid, p_regions bigint[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_professional(p_professional);
  delete from public.professional_regions where professional_id = p_professional and region_id <> all (p_regions);
  insert into public.professional_regions select p_professional, id from public.regions where id = any (p_regions) and active on conflict do nothing;
end $$;
create function public.add_vehicle(p_professional uuid, p_company uuid, p_plate text, p_type bigint, p_capacity integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare vid uuid;
begin
  if p_company is not null then
    if not (private.is_ops() or p_company in (select private.my_companies())) then raise exception 'forbidden' using errcode = '42501'; end if;
  else perform private.require_professional(p_professional); end if;
  if p_plate !~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$' then perform private.fail('invalid_plate'); end if;
  if exists (select 1 from public.vehicles where plate = p_plate) then perform private.fail('plate_taken'); end if;
  if not exists (select 1 from public.vehicle_types where id = p_type and active) then perform private.fail('invalid_type'); end if;
  insert into public.vehicles (vehicle_type_id, plate, capacity_kg, owner_professional_id, owner_company_id)
    values (p_type, p_plate, p_capacity, case when p_company is null then p_professional end, p_company) returning id into vid;
  if p_company is null then insert into public.professional_vehicles (professional_id, vehicle_id) values (p_professional, vid); end if;
  return vid;
end $$;
create function private.require_vehicle(v uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.vehicles x where x.id = v and (private.is_ops() or x.owner_professional_id = private.my_professional()
    or x.owner_company_id in (select private.my_companies()))) then raise exception 'forbidden' using errcode = '42501'; end if;
end $$;
create function public.set_vehicle_active(p_vehicle uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin perform private.require_vehicle(p_vehicle); update public.vehicles set active = p_active where id = p_vehicle; end $$;

-- Arquivos: pasta = professional/<id>/... ou company/<id>/...
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png']);
create function private.owns_folder(path text) returns boolean language sql stable security definer set search_path = '' as $$
  select case split_part(path, '/', 1) when 'professional' then split_part(path, '/', 2) = private.my_professional()::text
    when 'company' then split_part(path, '/', 2) in (select c::text from private.my_companies() c) else false end $$;
create policy documents_read on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (private.owns_folder(name) or (select private.is_ops())));
create policy documents_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (private.owns_folder(name) or (select private.is_ops())));

create function private.require_file(path text, folder text) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if path not like folder || '/%' or not exists (select 1 from storage.objects where bucket_id = 'documents' and name = path) then
    perform private.fail('missing_file');
  end if;
end $$;
create function public.add_document(p_professional uuid, p_type bigint, p_path text, p_expires date) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.document_types;
begin
  perform private.require_professional(p_professional);
  perform private.require_file(p_path, 'professional/' || p_professional);
  select * into strict t from public.document_types where id = p_type and active;
  if t.has_expiry and (p_expires is null or p_expires < private.today()) then perform private.fail('invalid_expiry'); end if;
  insert into public.professional_documents (professional_id, document_type_id, storage_path, expires_on)
    values (p_professional, p_type, p_path, case when t.has_expiry then p_expires end);
end $$;
create function public.add_vehicle_document(p_vehicle uuid, p_path text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.vehicles;
begin
  perform private.require_vehicle(p_vehicle);
  select * into strict v from public.vehicles where id = p_vehicle;
  perform private.require_file(p_path, case when v.owner_company_id is null then 'professional/' || v.owner_professional_id else 'company/' || v.owner_company_id end);
  insert into public.vehicle_documents (vehicle_id, kind, storage_path) values (p_vehicle, 'CRLV', p_path);
end $$;
create function public.review_document(p_id uuid, p_approve boolean, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare st public.review_status := case when p_approve then 'approved' else 'rejected' end;
begin
  perform private.require_ops();
  if not p_approve and length(trim(coalesce(p_note, ''))) < 5 then perform private.fail('missing_reason'); end if;
  update public.professional_documents set status = st, review_note = nullif(trim(p_note), ''), reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
  if not found then
    update public.vehicle_documents set status = st, review_note = nullif(trim(p_note), ''), reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
    if not found then perform private.fail('not_found'); end if;
  end if;
end $$;
-- Caminho do arquivo para quem pode ver. A abertura pela equipe fica registrada.
create function public.open_document(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare path text;
begin
  select storage_path into path from public.professional_documents where id = p_id
    union all select storage_path from public.vehicle_documents where id = p_id;
  if path is null then perform private.fail('not_found'); end if;
  if private.is_ops() then
    insert into public.audit_log (actor_id, action, table_name, record_id) values (auth.uid(), 'view', 'documents', p_id::text);
  elsif not private.owns_folder(path) then raise exception 'forbidden' using errcode = '42501'; end if;
  return path;
end $$;

-- Conta de recebimento: cifrada com chave guardada no Vault do banco.
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'payment_accounts_key', 'Cifra dos dados de recebimento');
create function private.payment_key() returns text language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'payment_accounts_key' $$;
create function public.save_payment_account(p_holder text, p_relation text, p_document text, p_pix_type text, p_pix_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.professionals;
begin
  select * into p from public.professionals where id = private.my_professional() for update;
  if p.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if length(trim(p_holder)) not between 3 and 120 then perform private.fail('missing_holder'); end if;
  if not (private.valid_cpf(p_document) or private.valid_cnpj(p_document)) then perform private.fail('invalid_holder_document'); end if;
  if p_relation = 'self' and p_document not in (p.cpf, coalesce(p.business_cnpj, p.cpf)) then perform private.fail('holder_mismatch'); end if;
  if not (case p_pix_type when 'cpf' then private.valid_cpf(p_pix_key) when 'cnpj' then private.valid_cnpj(p_pix_key)
    when 'phone' then p_pix_key ~ '^[0-9]{10,11}$' when 'email' then p_pix_key ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    when 'random' then p_pix_key ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' else false end) then perform private.fail('invalid_pix'); end if;
  update public.payment_accounts set active = false where professional_id = p.id and active;
  insert into public.payment_accounts (professional_id, holder_name, holder_relation, details_encrypted, masked)
  values (p.id, trim(p_holder), p_relation, extensions.pgp_sym_encrypt(jsonb_build_object('document', p_document,
    'pix_type', p_pix_type, 'pix_key', p_pix_key)::text, private.payment_key()), '•••• ' || right(p_pix_key, 4));
end $$;
create function public.reveal_payment_account(p_professional uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.payment_accounts;
begin
  if not private.has_role('finance') then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into a from public.payment_accounts where professional_id = p_professional and active;
  if a.id is null then return null; end if;
  insert into public.audit_log (actor_id, action, table_name, record_id) values (auth.uid(), 'view', 'payment_accounts', a.id::text);
  return extensions.pgp_sym_decrypt(a.details_encrypted, private.payment_key())::jsonb
    || jsonb_build_object('holder_name', a.holder_name, 'holder_relation', a.holder_relation);
end $$;

revoke execute on all functions in schema private from public;
grant execute on function private.is_ops, private.owns_folder to authenticated;
do $$ declare f text; begin
  foreach f in array array['save_company', 'save_professional', 'professional_pending', 'review_company', 'review_professional',
    'set_credit_limit', 'link_account', 'set_regions', 'add_vehicle', 'set_vehicle_active', 'add_document', 'add_vehicle_document',
    'review_document', 'open_document', 'save_payment_account', 'reveal_payment_account'] loop
    execute format('revoke execute on function public.%I from public, anon', f);
    execute format('grant execute on function public.%I to authenticated', f);
  end loop;
end $$;
