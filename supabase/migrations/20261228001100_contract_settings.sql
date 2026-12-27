-- Contratos automáticos: a Mlog informa os dados uma vez, e o sistema preenche os dois contratos ao publicar.
create table public.contract_settings (
  id boolean primary key default true check (id),
  legal_name text not null check (length(trim(legal_name)) between 3 and 150),
  cnpj text not null,
  address text not null check (length(trim(address)) between 10 and 250),
  city text not null check (length(trim(city)) between 2 and 80),
  refund_days int not null check (refund_days between 1 and 30),
  payout_days int not null check (payout_days between 1 and 30),
  contact_months int not null check (contact_months between 1 and 24),
  updated_at timestamptz not null default now(),
  check (legal_name || address || city !~ '[][]')
);
alter table public.contract_settings enable row level security;
revoke all on public.contract_settings from anon, authenticated;
grant select on public.contract_settings to authenticated;
create policy admin on public.contract_settings for select to authenticated using ((select private.has_role('admin')));
create trigger audit after insert or update or delete on public.contract_settings for each row execute function private.audit();

-- O texto com os campos fica guardado, para a próxima versão aproveitar as mudanças do advogado.
alter table public.contract_versions add column template text;

create function private.fill_contract(t text) returns text language plpgsql stable security definer set search_path = '' as $$
declare s public.contract_settings; partner text;
begin
  select * into s from public.contract_settings;
  if s.id is null then return t; end if;
  select partner_name into partner from public.payment_settings;
  t := replace(t, '[RAZÃO SOCIAL]', s.legal_name);
  t := replace(t, '[CNPJ DA MLOG]', regexp_replace(s.cnpj, '^(..)(...)(...)(....)(..)$', '\1.\2.\3/\4-\5'));
  t := replace(t, '[ENDEREÇO COMPLETO]', s.address);
  t := replace(t, '[CIDADE]', s.city);
  t := replace(t, '[DIAS PARA REEMBOLSO]', s.refund_days::text);
  t := replace(t, '[DIAS PARA REPASSE]', s.payout_days::text);
  t := replace(t, '[MESES DE CONTATO]', s.contact_months::text);
  return replace(t, '[NOME DO PARCEIRO]', coalesce(partner, 'indicado na plataforma'));
end $$;

create function public.contract_preview(p_text text) returns text language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return private.fill_contract(p_text);
end $$;

-- Guarda os dados e deixa um rascunho pronto quando algum contrato muda.
create function public.save_contract_settings(d jsonb, p_drafts jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare aud text; v public.contract_versions; ttl text; txt text; doc text := regexp_replace(upper(coalesce(d ->> 'cnpj', '')), '[^A-Z0-9]', '', 'g');
begin
  perform private.require_admin();
  if not private.valid_cnpj(doc) then perform private.fail('invalid_cnpj'); end if;
  begin
    insert into public.contract_settings (legal_name, cnpj, address, city, refund_days, payout_days, contact_months)
      values (trim(d ->> 'legal_name'), doc, trim(d ->> 'address'), trim(d ->> 'city'), (d ->> 'refund_days')::int, (d ->> 'payout_days')::int, (d ->> 'contact_months')::int)
      on conflict (id) do update set legal_name = excluded.legal_name, cnpj = excluded.cnpj, address = excluded.address, city = excluded.city,
        refund_days = excluded.refund_days, payout_days = excluded.payout_days, contact_months = excluded.contact_months, updated_at = now();
  exception when check_violation or not_null_violation or data_exception then perform private.fail('invalid_contract_settings');
  end;
  foreach aud in array array['company', 'professional'] loop
    continue when exists (select 1 from public.contract_versions where audience = aud and published_at is null);
    select * into v from public.contract_versions where id = private.current_contract(aud);
    ttl := coalesce(v.title, p_drafts -> aud ->> 'title'); txt := coalesce(v.template, v.body, p_drafts -> aud ->> 'body');
    continue when v.id is not null and private.fill_contract(txt) = v.body;
    perform public.save_contract_draft(ttl, txt, aud);
  end loop;
end $$;

create or replace function public.publish_contract(p_audience text default 'company') returns integer language plpgsql security definer set search_path = '' as $$
declare v public.contract_versions; n integer; c record;
begin
  perform private.require_admin();
  select * into v from public.contract_versions where published_at is null and audience = p_audience for update;
  if v.id is null then perform private.fail('no_draft'); end if;
  if private.fill_contract(v.body) like '%[%' or private.fill_contract(v.title) like '%[%' then perform private.fail('contract_blanks'); end if;
  select coalesce(max(number), 0) + 1 into n from public.contract_versions where audience = v.audience;
  update public.contract_versions set number = n, published_at = now(), template = v.body, title = private.fill_contract(v.title), body = private.fill_contract(v.body) where id = v.id;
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

create function public.publish_contracts() returns integer language plpgsql security definer set search_path = '' as $$
declare a text; n int := 0;
begin
  perform private.require_admin();
  for a in select audience from public.contract_versions where published_at is null order by audience loop
    perform public.publish_contract(a); n := n + 1;
  end loop;
  if n = 0 then perform private.fail('no_draft'); end if;
  return n;
end $$;

-- Cadastro aprovado: o contrato chega sozinho para a pessoa aceitar.
create function private.offer_contract() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'companies' then
    if private.contract_pending('company', new.id) then perform private.notify_company(new.id, null, 'Contrato da Mlog para aceitar', 'Leia e aceite para publicar serviços.'); end if;
  elsif private.contract_pending('professional', new.id) then
    perform private.notify_professional(new.id, null, 'Contrato da Mlog para aceitar', 'Leia e aceite para se candidatar às ofertas.');
  end if;
  return null;
end $$;
create trigger offer_contract after update of status on public.companies for each row when (new.status = 'approved' and old.status is distinct from new.status) execute function private.offer_contract();
create trigger offer_contract after update of status on public.professionals for each row when (new.status = 'approved' and old.status is distinct from new.status) execute function private.offer_contract();

revoke all on function private.fill_contract(text), private.offer_contract(), public.contract_preview(text), public.save_contract_settings(jsonb, jsonb), public.publish_contracts() from public, anon, authenticated;
grant execute on function public.contract_preview(text), public.save_contract_settings(jsonb, jsonb), public.publish_contracts() to authenticated;
