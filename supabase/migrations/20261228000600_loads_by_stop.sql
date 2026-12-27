-- Carga por valor fechado ou por entrega, e oferta recusada que continua visível enquanto estiver aberta.

-- A modalidade antiga sempre cobrou o valor da carga inteira. O nome passa a dizer isso.
update public.service_modalities set name = 'Veículo com motorista por carga' where name = 'Veículo com motorista por entrega';
insert into public.service_modalities (name, kind, unit, requires_rntrc, requires_ciot, worker_kind, active) values ('Veículo com motorista por entrega', 'freight', 'per_stop', true, true, 'carrier', true);

CREATE OR REPLACE FUNCTION private.publish_one(d jsonb)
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
    dest := case when m.unit <> 'per_day' then coalesce(dest, rpad(left(area, 200), 5)) end;
  else area := null; end if;
  if m.unit <> 'per_day' and (length(coalesce(dest, '')) < 5 or nullif(d ->> 'destination_region_id', '') is null) then perform private.fail('missing_destination'); end if;
  if begins is null or begins <= now() or begins > now() + interval '1 year' then perform private.fail('invalid_start'); end if;
  if ends is null or ends <= begins or ends > begins + interval '90 days' then perform private.fail('invalid_end'); end if;
  if m.unit = 'per_service' then n := 1; elsif m.unit = 'per_stop' then n := halts; elsif n not between 1 and 60 then perform private.fail('invalid_units'); end if;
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
  perform private.price_service(sid);
  -- A empresa partiu de um veículo: o convite sai junto, e nada é publicado se ele não servir.
  if nullif(d ->> 'wanted_vehicle', '') is not null then perform public.choose_vehicle(sid, (d ->> 'wanted_vehicle')::uuid); end if;
  return sid;
end $function$;

-- No volume do mês, a carga por entrega conta como uma, não uma por parada.
CREATE OR REPLACE FUNCTION private.month_units(p_company uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(sum(case when m.unit = 'per_stop' then 1 else s.units end), 0)::int from public.services s join public.service_modalities m on m.id = s.modality_id where company_id = p_company and status <> 'cancelled'
    and date_trunc('month', s.created_at at time zone 'America/Bahia') = date_trunc('month', now() at time zone 'America/Bahia');
$function$;

CREATE OR REPLACE FUNCTION public.quote_service(p_modality bigint, p_unit_price_cents bigint, p_units integer, p_company uuid DEFAULT NULL::uuid, p_vehicle_type bigint DEFAULT NULL::bigint, p_region bigint DEFAULT NULL::bigint, p_monthly_units integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare volume integer;
begin
  if not private.is_staff() and (p_company is null or p_company not in (select private.my_companies())) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- O volume informado só vale para simulação da equipe.
  if private.is_staff() then volume := p_monthly_units; end if;
  return private.quote(p_modality, p_unit_price_cents, p_units, p_company, p_vehicle_type, p_region,
    coalesce(volume, private.month_units(p_company) + case when exists (select 1 from public.service_modalities where id = p_modality and unit = 'per_stop') then 1 else p_units end));
end $function$;

drop function public.quote_loads(uuid, bigint, bigint, bigint, integer, bigint[]);
CREATE OR REPLACE FUNCTION public.quote_loads(p_company uuid, p_modality bigint, p_vehicle_type bigint, p_region bigint, p_units integer, p_prices bigint[], p_stops integer[] DEFAULT NULL::integer[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare q jsonb; price bigint; n integer := 0; base integer; paid bigint := 0; fee bigint := 0; low boolean := false; floor_price bigint; rule jsonb; mixed boolean := false; i integer := 0; amount integer;
  by_stop boolean := exists (select 1 from public.service_modalities where id = p_modality and unit = 'per_stop');
begin
  if p_company is null or not (private.is_staff() or p_company in (select private.my_companies())) then raise exception 'forbidden' using errcode = '42501'; end if;
  if coalesce(cardinality(p_prices), 0) not between 1 and 30 or (by_stop and cardinality(p_stops) is distinct from cardinality(p_prices)) then perform private.fail('invalid_loads'); end if;
  base := private.month_units(p_company);
  foreach price in array p_prices loop
    i := i + 1; amount := case when by_stop then p_stops[i] else p_units end; n := n + case when by_stop then 1 else p_units end;
    if by_stop and (amount is null or amount not between 1 and 200) then perform private.fail('invalid_stops'); end if;
    q := private.quote(p_modality, price, amount, p_company, p_vehicle_type, p_region, base + n);
    paid := paid + (q ->> 'contracted_cents')::bigint; fee := fee + (q ->> 'fee_cents')::bigint;
    if (q ->> 'below_minimum')::boolean then low := true; end if;
    floor_price := (q ->> 'minimum_cents')::bigint;
    mixed := mixed or (rule is not null and rule -> 'id' <> q #> '{fee_rule,id}'); rule := q -> 'fee_rule';
  end loop;
  return jsonb_build_object('contracted_cents', paid, 'fee_cents', fee, 'total_cents', paid + fee, 'monthly_units', base + n, 'minimum_cents', floor_price, 'below_minimum', low, 'fee_rule', case when not mixed then rule end);
end $function$;
revoke all on function public.quote_loads(uuid, bigint, bigint, bigint, integer, bigint[], integer[]) from public, anon;
grant execute on function public.quote_loads(uuid, bigint, bigint, bigint, integer, bigint[], integer[]) to authenticated;

-- Quem recusou ou retirou a candidatura continua vendo a oferta, no fim da lista. A empresa segue sem poder insistir.
CREATE OR REPLACE FUNCTION public.my_offers(p_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p public.professionals; r jsonb;
begin
  select * into p from public.professionals where id = private.my_professional();
  if p.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(private.service_card(s) || jsonb_build_object('application', a.status) order by coalesce(a.status in ('declined', 'withdrawn'), false), s.starts_at, s.id), '[]') into r
  from public.services s left join public.service_applications a on a.service_id = s.id and a.professional_id = p.id
  where s.status in ('available', 'negotiating') and s.starts_at > now() and (p_id is null or s.id = p_id)
    and s.origin_region_id in (select region_id from public.professional_regions where professional_id = p.id)
    and private.eligibility(s, p) is null;
  return r;
end $function$;
