-- O TAC leva cargas com o próprio veículo; o motorista dirige o veículo da empresa. Quem faz os dois marca as duas opções.
alter table public.service_modalities drop constraint service_modalities_worker_kind_check;
update public.service_modalities set worker_kind = 'carrier' where kind = 'freight';
alter table public.service_modalities add constraint service_modalities_worker_kind_check check (case kind when 'freight' then worker_kind = 'carrier' when 'helper_daily' then worker_kind not in ('driver', 'carrier') else worker_kind = 'driver' end);
update public.document_types set kinds = array_append(kinds, 'carrier') where 'driver' = any (kinds) and not 'carrier' = any (kinds);
update public.professionals p set kinds = array_append(kinds, 'carrier') where 'driver' = any (kinds) and not 'carrier' = any (kinds) and exists (select 1 from public.vehicles v where v.owner_professional_id = p.id);

create or replace function public.save_professional(p_id uuid, d jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  if ks && array['driver', 'carrier']::public.professional_kind[] and (coalesce(d ->> 'cnh_number', '') !~ '^[0-9]{11}$'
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
    cnh_number = case when ks && array['driver', 'carrier']::public.professional_kind[] then d ->> 'cnh_number' end,
    cnh_category = case when ks && array['driver', 'carrier']::public.professional_kind[] then d ->> 'cnh_category' end,
    cnh_expires_on = case when ks && array['driver', 'carrier']::public.professional_kind[] then (d ->> 'cnh_expires_on')::date end,
    status = case when staff then status else 'pending' end
  where id = pid;
  if not found then perform private.fail('not_found'); end if;
  return pid;
end $function$;

create or replace function public.available_vehicles(p_region bigint DEFAULT NULL::bigint, p_type bigint DEFAULT NULL::bigint, p_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r jsonb; today date := (now() at time zone 'America/Bahia')::date;
begin
  if not (private.is_ops() or exists (select 1 from public.companies where id in (select private.my_companies()) and status = 'approved')) then raise exception 'forbidden' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.rating desc nulls last, x.done desc, x.id), '[]') into r from (
    select v.id, t.id type_id, t.name type, v.body, v.capacity_kg, split_part(p.full_name, ' ', 1) driver, p.city,
      (select count(*) from public.professional_regions g where g.professional_id = p.id) cities,
      (select round(avg(w.rating), 1) from public.service_reviews w join public.services o on o.id = w.service_id where o.professional_id = p.id) rating,
      (select count(*) from public.services o where o.professional_id = p.id and o.status in ('awaiting_payment', 'paid')) done
    from public.vehicles v join public.vehicle_types t on t.id = v.vehicle_type_id and t.active join public.professionals p on p.id = v.owner_professional_id
    where v.active and p.status = 'approved' and 'carrier' = any (p.kinds) and p.cnh_expires_on >= today and private.cnh_ok(p.cnh_category, t.cnh) and private.has_crlv(v, today)
      and exists (select 1 from public.service_modalities m where m.kind = 'freight' and m.active and (not m.requires_rntrc or p.rntrc is not null))
      and (p_id is null or v.id = p_id) and (p_type is null or t.id = p_type)
      and (p_region is null or exists (select 1 from public.professional_regions g where g.professional_id = p.id and g.region_id = p_region))
    order by rating desc nulls last, done desc, v.id limit 60) x;
  return r;
end $function$;

create or replace function public.professional_pending(p_id uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  if p.kinds && array['driver', 'carrier']::public.professional_kind[] and p.cnh_expires_on < private.today() then r := r || 'CNH vencida nos dados do cadastro'::text; end if;
  if 'carrier' = any (p.kinds) then
    if p.rntrc is null then r := r || 'RNTRC não informado'::text; end if;
    if not exists (select 1 from public.vehicles where owner_professional_id = p.id and active) then r := r || 'Veículo não cadastrado'::text;
    elsif not exists (select 1 from public.vehicles v where v.owner_professional_id = p.id and v.active and private.has_crlv(v, private.today())) then
      r := r || case when exists (select 1 from public.vehicles v join public.vehicle_documents d on d.vehicle_id = v.id where v.owner_professional_id = p.id and v.active and d.status = 'pending') then 'CRLV do veículo: em análise' else 'CRLV do veículo: falta enviar' end;
    end if;
  end if;
  if p.business_cnpj is null then r := r || 'CNPJ ou MEI não informado'::text; end if;
  if not exists (select 1 from public.professional_regions where professional_id = p.id) then r := r || 'Nenhuma cidade de atendimento escolhida'::text; end if;
  if not exists (select 1 from public.payment_accounts where professional_id = p.id and active) then r := r || 'Conta para recebimento não informada'::text; end if;
  return r;
end $function$;

drop function public.add_vehicle(uuid, uuid, text, bigint, integer, text);
create or replace function public.add_vehicle(p_professional uuid, p_company uuid, p_plate text, p_type bigint, p_capacity integer, p_body text DEFAULT NULL::text, p_rntrc text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare vid uuid;
begin
  if p_company is not null then
    if not (private.is_ops() or p_company in (select private.my_companies())) then raise exception 'forbidden' using errcode = '42501'; end if;
  else perform private.require_professional(p_professional); end if;
  if p_plate !~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$' then perform private.fail('invalid_plate'); end if;
  if exists (select 1 from public.vehicles where plate = p_plate) then perform private.fail('plate_taken'); end if;
  if not exists (select 1 from public.vehicle_types where id = p_type and active) then perform private.fail('invalid_type'); end if;
  if p_body not in ('Aberta', 'Baú', 'Sider', 'Refrigerada', 'Outra') then perform private.fail('invalid_body'); end if;
  insert into public.vehicles (vehicle_type_id, plate, capacity_kg, body, owner_professional_id, owner_company_id)
    values (p_type, p_plate, p_capacity, p_body, case when p_company is null then p_professional end, p_company) returning id into vid;
  if p_company is null then
    insert into public.professional_vehicles (professional_id, vehicle_id) values (p_professional, vid);
    -- Quem agrega um veículo passa a atuar como TAC. O RNTRC já conferido não é trocado por aqui.
    update public.professionals set kinds = case when 'carrier' = any (kinds) then kinds else array_append(kinds, 'carrier') end, rntrc = coalesce(rntrc, left(nullif(trim(p_rntrc), ''), 40)) where id = p_professional;
  end if;
  return vid;
end $function$;

-- Cadastro do TAC em uma etapa: a pessoa e o veículo entram juntos, ou nada é gravado.
create function public.register_carrier(d jsonb, v jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare pid uuid;
begin
  if not coalesce(d -> 'kinds' ? 'carrier', false) then perform private.fail('missing_kinds'); end if;
  pid := public.save_professional(null, d);
  perform public.add_vehicle(pid, null, v ->> 'plate', (v ->> 'type')::bigint, (v ->> 'capacity')::integer, nullif(v ->> 'body', ''));
  return pid;
end $$;
revoke execute on function public.add_vehicle, public.register_carrier from public, anon;
grant execute on function public.add_vehicle, public.register_carrier to authenticated;
