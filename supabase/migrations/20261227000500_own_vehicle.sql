-- Veículo com motorista: o profissional oferece o próprio veículo com ele dirigindo.
update public.service_modalities set name = 'Veículo com motorista por entrega' where name = 'Frete com veículo do motorista';
insert into public.service_modalities (name, kind, unit, requires_rntrc, requires_ciot, active, worker_kind)
  values ('Veículo com motorista por diária', 'freight', 'per_day', true, true, true, 'driver');
insert into public.vehicle_types (name, cnh, active) values ('Bongo ou HR', 'B', true) on conflict (name) do nothing;

alter table public.vehicles add column body text check (body in ('Aberta', 'Baú', 'Sider', 'Refrigerada', 'Outra'));
alter table public.services add column stops integer check (stops between 1 and 200), add column areas text;

-- Só entra na carga o veículo ativo, do tipo pedido, que aguenta o peso e tem CRLV aprovado.
create function private.has_crlv(v public.vehicles, until date) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vehicle_documents d where d.vehicle_id = v.id and d.status = 'approved' and (d.expires_on is null or d.expires_on >= until)) $$;
create function private.vehicle_ok(v public.vehicles, s public.services) returns boolean language sql stable security definer set search_path = '' as $$
  select v.active and v.vehicle_type_id = s.vehicle_type_id and (s.weight_kg is null or coalesce(v.capacity_kg, 0) >= s.weight_kg)
    and private.has_crlv(v, (coalesce(s.due_at, s.starts_at) at time zone 'America/Bahia')::date) $$;

create or replace function private.service_card(s services)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('id', s.id, 'code', s.code, 'status', s.status, 'late', coalesce(private.is_late(s), false), 'modality', m.name, 'kind', m.kind, 'unit', m.unit,
    'company', coalesce(c.trade_name, c.legal_name), 'origin', s.origin, 'origin_city', o.city, 'destination', s.destination, 'destination_city', t.city,
    'starts_at', s.starts_at, 'due_at', s.due_at, 'vehicle_type', v.name, 'cnh', v.cnh, 'weight_kg', s.weight_kg, 'volume_m3', s.volume_m3,
    'unit_price_cents', s.unit_price_cents, 'units', s.units, 'value_cents', s.unit_price_cents * s.units, 'notes', s.notes, 'stops', s.stops, 'areas', s.areas)
  from public.service_modalities m join public.companies c on c.id = s.company_id join public.regions o on o.id = s.origin_region_id
    left join public.regions t on t.id = s.destination_region_id left join public.vehicle_types v on v.id = s.vehicle_type_id where m.id = s.modality_id $function$;

create or replace function private.eligibility(s services, p professionals)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m public.service_modalities; last_day date := (coalesce(s.due_at, s.starts_at) at time zone 'America/Bahia')::date;
begin
  select * into strict m from public.service_modalities where id = s.modality_id;
  if p.status <> 'approved' then return 'not_approved'; end if;
  if not m.worker_kind = any (p.kinds) then return 'wrong_kind'; end if;
  if not exists (select 1 from public.professional_regions where professional_id = p.id and region_id = s.origin_region_id) then return 'wrong_region'; end if;
  if m.kind <> 'helper_daily' then
    if p.cnh_expires_on is null or p.cnh_expires_on < last_day then return 'cnh_expired'; end if;
    if not private.cnh_ok(p.cnh_category, (select cnh from public.vehicle_types where id = s.vehicle_type_id)) then return 'wrong_cnh'; end if;
  end if;
  if m.requires_rntrc and p.rntrc is null then return 'missing_rntrc'; end if;
  if m.kind = 'freight' and not exists (select 1 from public.vehicles v where v.owner_professional_id = p.id and private.vehicle_ok(v, s)) then
    return 'missing_vehicle';
  end if;
  if exists (select 1 from public.services o where o.professional_id = p.id and o.id <> s.id and o.status in ('awaiting_pickup', 'in_progress')
      and tstzrange(o.starts_at, coalesce(o.due_at, o.starts_at), '[]') && tstzrange(s.starts_at, coalesce(s.due_at, s.starts_at), '[]')) then return 'busy'; end if;
  return null;
end $function$;

create or replace function public.answer_choice(p_service uuid, p_accept boolean, p_vehicle uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services := private.service_for(p_service, 'professional'); p public.professionals; why text;
begin
  perform private.require_status(s, 'professional_selected');
  if not p_accept then
    perform private.reopen(s, 'declined', 'Profissional recusou');
    perform private.notify_company(s.company_id, s.id, 'O profissional recusou o serviço ' || s.code, 'Escolha outra pessoa.');
    return;
  end if;
  if s.starts_at <= now() then perform private.fail('offer_expired'); end if;
  select * into strict p from public.professionals where id = s.professional_id for update;
  why := private.eligibility(s, p);
  if why is not null then perform private.fail(why); end if;
  if exists (select 1 from public.service_modalities where id = s.modality_id and kind = 'freight') then
    if not exists (select 1 from public.vehicles v where v.id = p_vehicle and v.owner_professional_id = p.id and private.vehicle_ok(v, s)) then perform private.fail('invalid_vehicle'); end if;
    update public.services set vehicle_id = p_vehicle where id = s.id;
  end if;
  update public.service_applications set status = 'accepted' where service_id = s.id and professional_id = p.id;
  perform private.move_service(s.id, 'awaiting_pickup');
  perform private.notify_company(s.company_id, s.id, p.full_name || ' aceitou o serviço ' || s.code);
end $function$;

create or replace function public.service_candidates(p_service uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services; r jsonb;
begin
  select * into s from public.services where id = p_service;
  if s.id is null or not (private.is_ops() or s.company_id in (select private.my_companies())) then raise exception 'forbidden' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.applied desc, x.rating desc nulls last, x.done desc, x.name), '[]') into r from (
    select p.id, p.full_name name, p.city, p.cnh_category cnh, coalesce(a.status = 'applied', false) applied,
      (select round(avg(w.rating), 1) from public.service_reviews w join public.services o on o.id = w.service_id where o.professional_id = p.id) rating,
      (select count(*) from public.services o where o.professional_id = p.id and o.status in ('awaiting_payment', 'paid')) done,
      (select string_agg(t.name || coalesce(' ' || lower(v.body), '') || ', ' || v.capacity_kg || ' kg', ' ou ' order by v.created_at) from public.vehicles v join public.vehicle_types t on t.id = v.vehicle_type_id
        where v.owner_professional_id = p.id and private.vehicle_ok(v, s) and exists (select 1 from public.service_modalities m where m.id = s.modality_id and m.kind = 'freight')) vehicle
    from public.professionals p join public.professional_regions g on g.professional_id = p.id and g.region_id = s.origin_region_id
      left join public.service_applications a on a.service_id = s.id and a.professional_id = p.id
    where p.status = 'approved' and coalesce(a.status, 'applied') not in ('declined', 'withdrawn') and private.eligibility(s, p) is null
    order by coalesce(a.status = 'applied', false) desc, rating desc nulls last, done desc limit 50) x;
  return r;
end $function$;

drop function public.add_vehicle(uuid, uuid, text, bigint, integer);
create or replace function public.add_vehicle(p_professional uuid, p_company uuid, p_plate text, p_type bigint, p_capacity integer, p_body text DEFAULT NULL::text)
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
  if p_company is null then insert into public.professional_vehicles (professional_id, vehicle_id) values (p_professional, vid); end if;
  return vid;
end $function$;

-- A empresa convida um veículo; a resposta continua sendo do dono dele.
create function public.choose_vehicle(p_service uuid, p_vehicle uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v public.vehicles; s public.services := private.service_for(p_service, 'company');
begin
  select * into v from public.vehicles where id = p_vehicle;
  if v.owner_professional_id is null or not private.vehicle_ok(v, s) or not exists (select 1 from public.service_modalities where id = s.modality_id and kind = 'freight') then perform private.fail('vehicle_unfit'); end if;
  perform public.choose_professional(p_service, v.owner_professional_id);
  update public.services set vehicle_id = v.id where id = s.id;
end $$;

create or replace function public.publish_service(d jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid := (d ->> 'company_id')::uuid; m public.service_modalities; v public.vehicles; sid uuid; vtype bigint := (d ->> 'vehicle_type_id')::bigint;
  begins timestamptz := (d ->> 'starts_at')::timestamptz; ends timestamptz := (d ->> 'due_at')::timestamptz; n integer := coalesce((d ->> 'units')::int, 1);
  area text := nullif(trim(d ->> 'areas'), ''); dest text := nullif(trim(d ->> 'destination'), ''); halts integer;
begin
  if cid is null or not (private.is_ops() or cid in (select private.my_companies())) then raise exception 'forbidden' using errcode = '42501'; end if;
  perform 1 from public.companies where id = cid and status = 'approved' for update;
  if not found then perform private.fail('company_not_approved'); end if;
  select * into m from public.service_modalities where id = (d ->> 'modality_id')::bigint and active;
  if m.id is null then perform private.fail('invalid_modality'); end if;
  if exists (select 1 from jsonb_each_text(d) where length(value) > 1000) or length(d ->> 'origin') > 200 or length(d ->> 'destination') > 200 then perform private.fail('too_long'); end if;
  if length(trim(coalesce(d ->> 'origin', ''))) < 5 then perform private.fail('missing_origin'); end if;
  -- Na carga com veículo do motorista, a entrega é descrita por paradas e bairros.
  if m.kind = 'freight' then
    if coalesce(d ->> 'stops', '') !~ '^[0-9]{1,3}$' or (d ->> 'stops')::int not between 1 and 200 then perform private.fail('invalid_stops'); end if;
    if length(coalesce(area, '')) < 3 then perform private.fail('missing_areas'); end if;
    halts := (d ->> 'stops')::int;
    dest := case when m.unit = 'per_service' then coalesce(dest, rpad(left(area, 200), 5)) end;
  else area := null; end if;
  if m.unit = 'per_service' and (length(coalesce(dest, '')) < 5 or nullif(d ->> 'destination_region_id', '') is null) then perform private.fail('missing_destination'); end if;
  if begins is null or begins <= now() or begins > now() + interval '1 year' then perform private.fail('invalid_start'); end if;
  if ends is null or ends <= begins or ends > begins + interval '90 days' then perform private.fail('invalid_end'); end if;
  if m.unit = 'per_service' then n := 1; elsif n not between 1 and 60 then perform private.fail('invalid_units'); end if;
  if nullif(d ->> 'vehicle_id', '') is not null then
    select * into v from public.vehicles where id = (d ->> 'vehicle_id')::uuid and owner_company_id = cid and active;
    if v.id is null or m.kind not in ('driver_daily', 'driver_trip') then perform private.fail('invalid_vehicle'); end if;
    vtype := v.vehicle_type_id;
  end if;
  if m.kind = 'helper_daily' then vtype := null;
  elsif not exists (select 1 from public.vehicle_types where id = vtype and active) then perform private.fail('invalid_type'); end if;
  if not exists (select 1 from public.regions where id = (d ->> 'origin_region_id')::bigint and active)
    or (nullif(d ->> 'destination_region_id', '') is not null and not exists (select 1 from public.regions where id = (d ->> 'destination_region_id')::bigint)) then perform private.fail('invalid_region'); end if;
  insert into public.services (company_id, modality_id, origin, origin_region_id, destination, destination_region_id, starts_at, due_at,
    vehicle_type_id, vehicle_id, weight_kg, volume_m3, unit_price_cents, units, notes, stops, areas)
  values (cid, m.id, trim(d ->> 'origin'), (d ->> 'origin_region_id')::bigint, dest, nullif(d ->> 'destination_region_id', '')::bigint,
    begins, ends, vtype, v.id, nullif(d ->> 'weight_kg', '')::numeric, nullif(d ->> 'volume_m3', '')::numeric, (d ->> 'unit_price_cents')::bigint, n, nullif(trim(d ->> 'notes'), ''), halts, area)
  returning id into sid;
  insert into public.service_status_history (service_id, to_status) values (sid, 'available');
  perform private.reserve_service(sid);
  -- A empresa partiu de um veículo: o convite sai junto, e nada é publicado se ele não servir.
  if nullif(d ->> 'wanted_vehicle', '') is not null then perform public.choose_vehicle(sid, (d ->> 'wanted_vehicle')::uuid); end if;
  return sid;
end $function$;

-- Vitrine para as empresas: sem placa, sobrenome ou telefone.
create function public.available_vehicles(p_region bigint default null, p_type bigint default null, p_id uuid default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r jsonb; today date := (now() at time zone 'America/Bahia')::date;
begin
  if not (private.is_ops() or exists (select 1 from public.companies where id in (select private.my_companies()) and status = 'approved')) then raise exception 'forbidden' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.rating desc nulls last, x.done desc, x.id), '[]') into r from (
    select v.id, t.id type_id, t.name type, v.body, v.capacity_kg, split_part(p.full_name, ' ', 1) driver, p.city,
      (select count(*) from public.professional_regions g where g.professional_id = p.id) cities,
      (select round(avg(w.rating), 1) from public.service_reviews w join public.services o on o.id = w.service_id where o.professional_id = p.id) rating,
      (select count(*) from public.services o where o.professional_id = p.id and o.status in ('awaiting_payment', 'paid')) done
    from public.vehicles v join public.vehicle_types t on t.id = v.vehicle_type_id and t.active join public.professionals p on p.id = v.owner_professional_id
    where v.active and p.status = 'approved' and 'driver' = any (p.kinds) and p.cnh_expires_on >= today and private.cnh_ok(p.cnh_category, t.cnh) and private.has_crlv(v, today)
      and exists (select 1 from public.service_modalities m where m.kind = 'freight' and m.active and (not m.requires_rntrc or p.rntrc is not null))
      and (p_id is null or v.id = p_id) and (p_type is null or t.id = p_type)
      and (p_region is null or exists (select 1 from public.professional_regions g where g.professional_id = p.id and g.region_id = p_region))
    order by rating desc nulls last, done desc, v.id limit 60) x;
  return r;
end $$;

revoke execute on all functions in schema private from public;
revoke execute on function public.add_vehicle, public.choose_vehicle, public.available_vehicles from public, anon;
grant execute on function public.add_vehicle, public.choose_vehicle, public.available_vehicles to authenticated;
