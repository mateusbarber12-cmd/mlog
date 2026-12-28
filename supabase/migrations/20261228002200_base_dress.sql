-- Vestimenta padrão da Mlog, igual para motorista, ajudante e transportador.
CREATE OR REPLACE FUNCTION private.publish_one(d jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid := (d ->> 'company_id')::uuid; m public.service_modalities; v public.vehicles; sid uuid; vtype bigint := (d ->> 'vehicle_type_id')::bigint;
  begins timestamptz := (d ->> 'starts_at')::timestamptz; ends timestamptz := (d ->> 'due_at')::timestamptz; n integer := coalesce((d ->> 'units')::int, 1);
  area text := nullif(trim(d ->> 'areas'), ''); wear text[]; wear_note text := nullif(trim(d ->> 'dress_note'), ''); dest text := nullif(trim(d ->> 'destination'), ''); halts integer;
begin
  if cid is null or not (private.is_ops() or cid in (select private.my_companies())) then raise exception 'forbidden' using errcode = '42501'; end if;
  perform 1 from public.companies where id = cid and status = 'approved' for update;
  if not found then perform private.fail('company_not_approved'); end if;
  select * into m from public.service_modalities where id = (d ->> 'modality_id')::bigint and active;
  if m.id is null then perform private.fail('invalid_modality'); end if;
  if exists (select 1 from jsonb_each_text(d) where length(value) > 1000) or length(d ->> 'origin') > 200 or length(d ->> 'destination') > 200 then perform private.fail('too_long'); end if;
  if length(trim(coalesce(d ->> 'origin', ''))) < 5 then perform private.fail('missing_origin'); end if;
  if jsonb_typeof(d -> 'dress') = 'array' then select nullif(array_agg(distinct x), '{}') into wear from jsonb_array_elements_text(d -> 'dress') x; end if;
  if not coalesce(wear <@ array['trousers', 'closed_shoes', 'boots', 'vest', 'helmet', 'gloves'], true) or length(wear_note) > 200 then perform private.fail('invalid_dress'); end if;
  -- Sapato fechado e colete refletivo valem para todo serviço. A empresa só acrescenta.
  select array_agg(distinct x order by x) into wear from unnest(coalesce(wear, '{}') || array['closed_shoes', 'vest']) x;
  -- Na carga com veículo do motorista, a entrega é descrita por paradas e bairros.
  if m.kind = 'freight' then
    if coalesce(d ->> 'stops', '') !~ '^[0-9]{1,3}$' or (d ->> 'stops')::int not between 1 and 200 then perform private.fail('invalid_stops'); end if;
    if length(coalesce(area, '')) < 3 then perform private.fail('missing_areas'); end if;
    halts := (d ->> 'stops')::int;
    if coalesce(d ->> 'distance_km', '') !~ '^[0-9]{1,5}$' or (d ->> 'distance_km')::int not between 1 and 10000 then perform private.fail('invalid_distance'); end if;
    if nullif(trim(d ->> 'appointment'), '') is not null and length(trim(d ->> 'appointment')) not between 3 and 500 then perform private.fail('invalid_appointment'); end if;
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
    vehicle_type_id, vehicle_id, weight_kg, volume_m3, unit_price_cents, units, notes, stops, areas,
    distance_km, dedicated, appointment, fuel, toll, unloading, dress, dress_note)
  values (cid, m.id, trim(d ->> 'origin'), (d ->> 'origin_region_id')::bigint, dest, nullif(d ->> 'destination_region_id', '')::bigint,
    begins, ends, vtype, v.id, nullif(d ->> 'weight_kg', '')::numeric, nullif(d ->> 'volume_m3', '')::numeric, (d ->> 'unit_price_cents')::bigint, n, nullif(trim(d ->> 'notes'), ''), halts, area,
    case when m.kind = 'freight' then (d ->> 'distance_km')::int end, m.kind = 'freight' and coalesce((d ->> 'dedicated')::boolean, false), case when m.kind = 'freight' then nullif(trim(d ->> 'appointment'), '') end,
    case when m.kind = 'freight' then 'driver' end, null, case when m.kind = 'freight' then 'driver' end, wear, wear_note)
  returning id into sid;
  insert into public.service_status_history (service_id, to_status) values (sid, 'available');
  perform private.price_service(sid);
  -- A empresa partiu de um veículo: o convite sai junto, e nada é publicado se ele não servir.
  if nullif(d ->> 'wanted_vehicle', '') is not null then perform public.choose_vehicle(sid, (d ->> 'wanted_vehicle')::uuid); end if;
  return sid;
end $function$;
