-- O mesmo registro de contrato passa a valer também para motoristas e ajudantes, com numeração própria.
alter table public.contract_versions add column audience text not null default 'company' check (audience in ('company', 'professional'));
alter table public.contract_versions drop constraint contract_versions_number_key;
alter table public.contract_versions add unique (audience, number);
drop index public.one_contract_draft;
create unique index one_contract_draft on public.contract_versions (audience) where published_at is null;

alter table public.contract_acceptances alter column company_id drop not null;
alter table public.contract_acceptances add column professional_id uuid references public.professionals (id) on delete cascade;
alter table public.contract_acceptances add check (num_nonnulls(company_id, professional_id) = 1);
alter table public.contract_acceptances add unique (version_id, professional_id);
alter table public.contract_acceptances rename column company_name to party_name;
alter table public.contract_acceptances rename column company_cnpj to party_document;
create index on public.contract_acceptances (professional_id, accepted_at desc);
drop policy staff_or_member on public.contract_acceptances;
create policy staff_or_party on public.contract_acceptances for select to authenticated
  using ((select private.is_staff()) or company_id in (select private.my_companies()) or professional_id = (select private.my_professional()));

drop function public.save_contract_draft(text, text);
drop function public.publish_contract();
drop function public.accept_contract(uuid, text, text);
drop trigger require_contract on public.services;
drop function private.require_contract();
drop function private.contract_pending(uuid);
drop function private.current_contract();

create function private.current_contract(aud text) returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.contract_versions where audience = aud and published_at is not null order by number desc limit 1 $$;
create function private.contract_pending(aud text, party uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select private.current_contract(aud) is not null and not exists (select 1 from public.contract_acceptances
    where version_id = private.current_contract(aud) and party = case aud when 'company' then company_id else professional_id end) $$;

create function public.save_contract_draft(p_title text, p_body text, p_audience text default 'company') returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if coalesce(p_audience, '') not in ('company', 'professional') or length(trim(coalesce(p_title, ''))) not between 5 and 150 or length(trim(coalesce(p_body, ''))) not between 200 and 60000 then perform private.fail('invalid_contract'); end if;
  update public.contract_versions set title = trim(p_title), body = trim(p_body) where published_at is null and audience = p_audience;
  if not found then insert into public.contract_versions (title, body, audience) values (trim(p_title), trim(p_body), p_audience); end if;
end $$;

create function public.publish_contract(p_audience text default 'company') returns integer language plpgsql security definer set search_path = '' as $$
declare v public.contract_versions; n integer; c record;
begin
  perform private.require_admin();
  select * into v from public.contract_versions where published_at is null and audience = p_audience for update;
  if v.id is null then perform private.fail('no_draft'); end if;
  if v.body like '%[%' or v.title like '%[%' then perform private.fail('contract_blanks'); end if;
  select coalesce(max(number), 0) + 1 into n from public.contract_versions where audience = v.audience;
  update public.contract_versions set number = n, published_at = now() where id = v.id;
  if v.audience = 'company' then
    for c in select id from public.companies where status = 'approved' loop
      perform private.notify_company(c.id, null, 'Contrato da Mlog para aceitar', 'Leia e aceite para continuar publicando serviços.');
    end loop;
  else
    for c in select id from public.professionals where status = 'approved' loop
      perform private.notify_professional(c.id, null, 'Contrato da Mlog para aceitar', 'Leia e aceite para continuar se candidatando.');
    end loop;
  end if;
  return n;
end $$;

-- O profissional assina por si: nome e documento vêm do cadastro aprovado.
create function public.accept_contract(p_version uuid, p_name text default null, p_role text default null) returns void language plpgsql security definer set search_path = '' as $$
declare v public.contract_versions; c public.companies; p public.professionals; mail text; hash text;
begin
  select * into c from public.companies where id in (select private.my_companies()) and status = 'approved' limit 1;
  select * into p from public.professionals where id = private.my_professional() and status = 'approved';
  if c.id is null and p.id is null then perform private.fail('registration_not_approved'); end if;
  if c.id is not null and (length(trim(coalesce(p_name, ''))) not between 5 and 120 or length(trim(coalesce(p_role, ''))) not between 2 and 60) then perform private.fail('invalid_signer'); end if;
  select * into v from public.contract_versions where id = p_version;
  if v.id is null or v.id is distinct from private.current_contract(case when c.id is null then 'professional' else 'company' end) then perform private.fail('contract_changed'); end if;
  select email into mail from auth.users where id = auth.uid();
  hash := encode(sha256(convert_to(v.title || E'\n' || v.body, 'UTF8')), 'hex');
  if c.id is not null then
    insert into public.contract_acceptances (version_id, company_id, party_name, party_document, signer_name, signer_role, signer_email, body_hash)
      values (v.id, c.id, c.legal_name, c.cnpj, trim(p_name), trim(p_role), mail, hash) on conflict (version_id, company_id) do nothing;
  else
    insert into public.contract_acceptances (version_id, professional_id, party_name, party_document, signer_name, signer_role, signer_email, body_hash)
      values (v.id, p.id, p.full_name, coalesce(p.business_cnpj, p.cpf), p.full_name, 'Profissional', mail, hash) on conflict (version_id, professional_id) do nothing;
  end if;
end $$;

create function private.require_contract() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'services' then
    if new.company_id in (select private.my_companies()) and private.contract_pending('company', new.company_id) then perform private.fail('contract_pending'); end if;
  elsif new.status in ('applied', 'accepted') and new.professional_id = private.my_professional() and private.contract_pending('professional', new.professional_id) then
    perform private.fail('contract_pending');
  end if;
  return new;
end $$;
create trigger require_contract before insert on public.services for each row execute function private.require_contract();
create trigger require_contract before insert or update of status on public.service_applications for each row execute function private.require_contract();

revoke execute on all functions in schema private from public;
revoke execute on function public.save_contract_draft, public.publish_contract, public.accept_contract from public, anon;
grant execute on function public.save_contract_draft, public.publish_contract, public.accept_contract to authenticated;
