-- Segurança do frete, contrato do agregado, propostas de valor, favoritos e recuperação de senha pelo CPF.

-- 1. Piso mínimo do frete (ANTT). Os coeficientes são digitados pela administração a partir da tabela oficial.
alter table public.vehicle_types add column floor_axles smallint not null default 2 check (floor_axles in (0, 2, 3, 4, 5, 6, 7, 9));
comment on column public.vehicle_types.floor_axles is 'Eixos usados no piso mínimo do frete. Zero: o piso não se aplica a este veículo.';
update public.vehicle_types set floor_axles = case name when 'Truck' then 3 when 'Bitruck' then 4 when 'Carreta' then 6 when 'Bitrem' then 7 when 'Rodotrem' then 9 else 2 end;
create table public.antt_rates (
  id bigint generated always as identity primary key,
  cargo text not null check (cargo in ('general', 'neo', 'chilled', 'bulk')),
  axles smallint not null check (axles in (2, 3, 4, 5, 6, 7, 9)),
  ccd numeric(8, 4) not null check (ccd > 0 and ccd < 1000),
  cc_cents bigint not null check (cc_cents >= 0 and cc_cents < 100000000),
  valid_from date not null,
  source text not null check (length(source) between 5 and 150),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (cargo, axles, valid_from)
);
alter table public.antt_rates enable row level security;
revoke all on public.antt_rates from anon, authenticated;
grant select on public.antt_rates to authenticated;
create policy read on public.antt_rates for select to authenticated using (private.is_staff());
create trigger audit after insert or update or delete on public.antt_rates for each row execute function private.audit();

create function public.save_antt_rates(p_cargo text, p_valid_from date, p_source text, p_rows jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_valid_from is null or p_valid_from > current_date + 60 or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) = 0 then perform private.fail('invalid_rates'); end if;
  insert into public.antt_rates (cargo, axles, ccd, cc_cents, valid_from, source)
    select p_cargo, (x ->> 'axles')::smallint, (x ->> 'ccd')::numeric, (x ->> 'cc_cents')::bigint, p_valid_from, trim(p_source) from jsonb_array_elements(p_rows) x
    on conflict (cargo, axles, valid_from) do update set ccd = excluded.ccd, cc_cents = excluded.cc_cents, source = excluded.source, created_by = auth.uid(), created_at = now();
exception when check_violation or not_null_violation or data_exception then perform private.fail('invalid_rates');
end $$;

create function public.set_floor_axles(p_type bigint, p_axles integer) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.vehicle_types set floor_axles = p_axles where id = p_type;
exception when check_violation then perform private.fail('invalid_rates');
end $$;

-- Piso de uma viagem: distância x CCD + CC. Só vale para carga lotação.
create function private.freight_floor(p_kind text, p_cargo text, p_type bigint, p_km integer) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare n smallint; r public.antt_rates;
begin
  if p_kind is distinct from 'full' then return jsonb_build_object('applies', false); end if;
  select floor_axles into n from public.vehicle_types where id = p_type;
  if coalesce(n, 2) = 0 then return jsonb_build_object('applies', false); end if;
  select * into r from public.antt_rates where cargo = p_cargo and axles = coalesce(n, 2) and valid_from <= (now() at time zone 'America/Bahia')::date order by valid_from desc limit 1;
  if r.id is null then return jsonb_build_object('applies', true, 'cents', null); end if;
  return jsonb_build_object('applies', true, 'cents', ceil((r.ccd * p_km) * 100)::bigint + r.cc_cents, 'axles', r.axles, 'source', r.source);
end $$;
create function public.check_floors(p_vehicle_type bigint, p_loads jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(p_loads) is distinct from 'array' or jsonb_array_length(p_loads) not between 1 and 30 then perform private.fail('invalid_loads'); end if;
  return (select jsonb_agg(private.freight_floor(x ->> 'load_kind', x ->> 'cargo', p_vehicle_type, (x ->> 'distance_km')::int) order by i) from jsonb_array_elements(p_loads) with ordinality t(x, i));
end $$;

-- 2. Tipo de carga, vale-pedágio e seguro.
alter table public.services
  add column load_kind text check (load_kind in ('full', 'partial')),
  add column cargo text check (cargo in ('general', 'neo', 'chilled', 'bulk')),
  add column toll_cents bigint check (toll_cents > 0),
  add column insurance_by text check (insurance_by in ('company', 'driver')),
  add column floor_cents bigint,
  add column offer_price_cents bigint;
comment on column public.services.offer_price_cents is 'Valor publicado, guardado quando uma proposta maior é aceita.';
alter table public.service_compliance add column toll_voucher text check (length(toll_voucher) between 3 and 60),
  add column insurer text check (length(insurer) between 2 and 100), add column policy text check (length(policy) between 3 and 60);

create function public.set_load_docs(p_service uuid, d jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare s public.services := private.service_for(p_service, 'any'); own boolean := s.company_id in (select private.my_companies()); mine boolean := s.professional_id = private.my_professional();
  voucher text := nullif(trim(d ->> 'toll_voucher'), ''); firm text := nullif(trim(d ->> 'insurer'), ''); num text := nullif(trim(d ->> 'policy'), '');
begin
  perform private.require_status(s, 'available', 'negotiating', 'professional_selected', 'awaiting_pickup');
  if voucher is null and num is null then perform private.fail('missing_load_docs'); end if;
  if voucher is not null and (s.toll is distinct from 'company' or not (coalesce(own, false) or private.is_ops())) then raise exception 'forbidden' using errcode = '42501'; end if;
  if num is not null or firm is not null then
    if firm is null or num is null then perform private.fail('invalid_insurance'); end if;
    if not (private.is_ops() or coalesce(case s.insurance_by when 'company' then own when 'driver' then mine end, false)) then raise exception 'forbidden' using errcode = '42501'; end if;
  end if;
  insert into public.service_compliance (service_id, toll_voucher, insurer, policy) values (s.id, voucher, firm, num)
    on conflict (service_id) do update set toll_voucher = coalesce(excluded.toll_voucher, public.service_compliance.toll_voucher), insurer = coalesce(excluded.insurer, public.service_compliance.insurer), policy = coalesce(excluded.policy, public.service_compliance.policy);
exception when check_violation then perform private.fail('invalid_insurance');
end $$;

CREATE OR REPLACE FUNCTION private.publish_one(d jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid := (d ->> 'company_id')::uuid; m public.service_modalities; v public.vehicles; sid uuid; vtype bigint := (d ->> 'vehicle_type_id')::bigint;
  begins timestamptz := (d ->> 'starts_at')::timestamptz; ends timestamptz := (d ->> 'due_at')::timestamptz; n integer := coalesce((d ->> 'units')::int, 1);
  area text := nullif(trim(d ->> 'areas'), ''); wear text[]; wear_note text := nullif(trim(d ->> 'dress_note'), ''); dest text := nullif(trim(d ->> 'destination'), ''); halts integer; limits jsonb; price bigint := (d ->> 'unit_price_cents')::bigint;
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
    if coalesce(d ->> 'load_kind', '') not in ('full', 'partial') or coalesce(d ->> 'cargo', '') not in ('general', 'neo', 'chilled', 'bulk') then perform private.fail('missing_cargo'); end if;
    if d ->> 'load_kind' = 'partial' and coalesce((d ->> 'dedicated')::boolean, false) then perform private.fail('dedicated_is_full'); end if;
    if coalesce(d ->> 'toll', '') not in ('none', 'company') or (d ->> 'toll' = 'company' and coalesce(nullif(d ->> 'toll_cents', '')::bigint, 0) <= 0) then perform private.fail('invalid_toll'); end if;
    if coalesce(d ->> 'insurance_by', '') not in ('company', 'driver') or (d ->> 'insurance_by' = 'company' and (length(trim(coalesce(d ->> 'insurer', ''))) not between 2 and 100 or length(trim(coalesce(d ->> 'policy', ''))) not between 3 and 60)) then perform private.fail('invalid_insurance'); end if;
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
  if m.kind = 'freight' then
    limits := private.freight_floor(d ->> 'load_kind', d ->> 'cargo', vtype, (d ->> 'distance_km')::int);
    -- Sem a tabela oficial cadastrada, empresa real não publica lotação. A conta de teste segue, para simular.
    if (limits ->> 'applies')::boolean and limits ->> 'cents' is null and not (select is_test from public.companies where id = cid) then perform private.fail('floor_unknown'); end if;
    if (price * case when m.unit = 'per_stop' then n else 1 end) < (limits ->> 'cents')::bigint then perform private.fail('below_floor'); end if;
  end if;
  insert into public.services (company_id, modality_id, origin, origin_region_id, destination, destination_region_id, starts_at, due_at,
    vehicle_type_id, vehicle_id, weight_kg, volume_m3, unit_price_cents, units, notes, stops, areas,
    distance_km, dedicated, appointment, fuel, toll, unloading, dress, dress_note, load_kind, cargo, toll_cents, insurance_by, floor_cents)
  values (cid, m.id, trim(d ->> 'origin'), (d ->> 'origin_region_id')::bigint, dest, nullif(d ->> 'destination_region_id', '')::bigint,
    begins, ends, vtype, v.id, nullif(d ->> 'weight_kg', '')::numeric, nullif(d ->> 'volume_m3', '')::numeric, (d ->> 'unit_price_cents')::bigint, n, nullif(trim(d ->> 'notes'), ''), halts, area,
    case when m.kind = 'freight' then (d ->> 'distance_km')::int end, m.kind = 'freight' and coalesce((d ->> 'dedicated')::boolean, false), case when m.kind = 'freight' then nullif(trim(d ->> 'appointment'), '') end,
    case when m.kind = 'freight' then 'driver' end, case when m.kind = 'freight' then d ->> 'toll' end, case when m.kind = 'freight' then 'driver' end, wear, wear_note,
    case when m.kind = 'freight' then d ->> 'load_kind' end, case when m.kind = 'freight' then d ->> 'cargo' end, case when m.kind = 'freight' and d ->> 'toll' = 'company' then (d ->> 'toll_cents')::bigint end, case when m.kind = 'freight' then d ->> 'insurance_by' end, (limits ->> 'cents')::bigint)
  returning id into sid;
  insert into public.service_status_history (service_id, to_status) values (sid, 'available');
  if m.kind = 'freight' and d ->> 'insurance_by' = 'company' then insert into public.service_compliance (service_id, insurer, policy) values (sid, trim(d ->> 'insurer'), trim(d ->> 'policy')); end if;
  perform private.price_service(sid);
  -- A empresa partiu de um veículo: o convite sai junto, e nada é publicado se ele não servir.
  if nullif(d ->> 'wanted_vehicle', '') is not null then perform public.choose_vehicle(sid, (d ->> 'wanted_vehicle')::uuid); end if;
  return sid;
end $function$;

CREATE OR REPLACE FUNCTION private.service_card(s services)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('id', s.id, 'code', s.code, 'status', s.status, 'late', coalesce(private.is_late(s), false), 'modality', m.name, 'kind', m.kind, 'unit', m.unit,
    'company', coalesce(c.trade_name, c.legal_name), 'origin', s.origin, 'origin_city', o.city, 'destination', s.destination, 'destination_city', t.city,
    'starts_at', s.starts_at, 'due_at', s.due_at, 'vehicle_type', v.name, 'cnh', v.cnh, 'weight_kg', s.weight_kg, 'volume_m3', s.volume_m3,
    'unit_price_cents', s.unit_price_cents, 'units', s.units, 'value_cents', s.unit_price_cents * s.units, 'notes', s.notes, 'stops', s.stops, 'areas', s.areas,
    'distance_km', s.distance_km, 'dedicated', s.dedicated, 'appointment', s.appointment, 'fuel', s.fuel, 'toll', s.toll, 'unloading', s.unloading, 'dress', s.dress, 'dress_note', s.dress_note,
    'load_kind', s.load_kind, 'cargo', s.cargo, 'toll_cents', s.toll_cents, 'insurance_by', s.insurance_by, 'floor_cents', s.floor_cents)
  from public.service_modalities m join public.companies c on c.id = s.company_id join public.regions o on o.id = s.origin_region_id
    left join public.regions t on t.id = s.destination_region_id left join public.vehicle_types v on v.id = s.vehicle_type_id where m.id = s.modality_id $function$;

CREATE OR REPLACE FUNCTION public.start_service(p_service uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services := private.service_for(p_service, 'professional');
begin
  perform private.require_status(s, 'awaiting_pickup');
  if now() < s.starts_at - interval '12 hours' then perform private.fail('too_early_start'); end if;
  if exists (select 1 from public.service_modalities where id = s.modality_id and requires_ciot)
    and not exists (select 1 from public.service_compliance where service_id = s.id and ciot is not null) then perform private.fail('missing_ciot'); end if;
  if s.load_kind is not null then
    if s.toll = 'company' and not exists (select 1 from public.service_compliance where service_id = s.id and toll_voucher is not null) then perform private.fail('missing_toll'); end if;
    if not exists (select 1 from public.service_compliance where service_id = s.id and policy is not null) then perform private.fail('missing_insurance'); end if;
  end if;
  perform private.move_service(s.id, 'in_progress');
  perform private.notify_company(s.company_id, s.id, 'Serviço ' || s.code || ' iniciado');
end $function$;

-- 3. Contrato próprio do transportador com veículo.
alter table public.contract_versions drop constraint contract_versions_audience_check;
alter table public.contract_versions add constraint contract_versions_audience_check check (audience in ('company', 'professional', 'carrier'));
-- Contratos que o cadastro precisa aceitar, conforme as funções da pessoa.
create function private.contracts_of(k public.professional_kind[]) returns text[] language sql immutable set search_path = '' as $$
  select array_remove(array[case when k && '{driver,helper}' then 'professional' end, case when 'carrier' = any (k) then 'carrier' end], null) $$;

CREATE OR REPLACE FUNCTION public.save_contract_draft(p_title text, p_body text, p_audience text DEFAULT 'company'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.require_admin();
  if coalesce(p_audience, '') not in ('company', 'professional', 'carrier') or length(trim(coalesce(p_title, ''))) not between 5 and 150 or length(trim(coalesce(p_body, ''))) not between 200 and 60000 then perform private.fail('invalid_contract'); end if;
  update public.contract_versions set title = trim(p_title), body = trim(p_body) where published_at is null and audience = p_audience;
  if not found then insert into public.contract_versions (title, body, audience) values (trim(p_title), trim(p_body), p_audience); end if;
end $function$;

CREATE OR REPLACE FUNCTION public.save_contract_settings(d jsonb, p_drafts jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  foreach aud in array array['company', 'professional', 'carrier'] loop
    continue when exists (select 1 from public.contract_versions where audience = aud and published_at is null);
    select * into v from public.contract_versions where id = private.current_contract(aud);
    ttl := coalesce(v.title, p_drafts -> aud ->> 'title'); txt := coalesce(v.template, v.body, p_drafts -> aud ->> 'body');
    continue when txt is null;
    continue when v.id is not null and private.fill_contract(txt) = v.body;
    perform public.save_contract_draft(ttl, txt, aud);
  end loop;
end $function$;

CREATE OR REPLACE FUNCTION public.publish_contract(p_audience text DEFAULT 'company'::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    for c in select id from public.professionals where status = 'approved' and v.audience = any (private.contracts_of(kinds)) loop
      perform private.notify_professional(c.id, null, 'Contrato da Mlog para aceitar', 'Leia e aceite para continuar se candidatando.');
    end loop;
  end if;
  return n;
end $function$;

CREATE OR REPLACE FUNCTION private.require_contract()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_table_name = 'services' then
    if new.company_id in (select private.my_companies()) and private.contract_pending('company', new.company_id) then perform private.fail('contract_pending'); end if;
  elsif new.status in ('applied', 'accepted') and new.professional_id = private.my_professional() and private.contract_pending((select case m.kind when 'freight' then 'carrier' else 'professional' end from public.services s join public.service_modalities m on m.id = s.modality_id where s.id = new.service_id), new.professional_id) then
    perform private.fail('contract_pending');
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION private.offer_contract()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_table_name = 'companies' then
    if private.contract_pending('company', new.id) then perform private.notify_company(new.id, null, 'Contrato da Mlog para aceitar', 'Leia e aceite para publicar serviços.'); end if;
  elsif exists (select 1 from unnest(private.contracts_of(new.kinds)) a where private.contract_pending(a, new.id)) then
    perform private.notify_professional(new.id, null, 'Contrato da Mlog para aceitar', 'Leia e aceite para se candidatar às ofertas.');
  end if;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION public.accept_contract(p_version uuid, p_name text DEFAULT NULL::text, p_role text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v public.contract_versions; c public.companies; p public.professionals; mail text; hash text;
begin
  select * into c from public.companies where id in (select private.my_companies()) and status = 'approved' limit 1;
  select * into p from public.professionals where id = private.my_professional() and status in ('pending', 'approved');
  if c.id is null and p.id is null then perform private.fail('registration_not_approved'); end if;
  if c.id is not null and (length(trim(coalesce(p_name, ''))) not between 5 and 120 or length(trim(coalesce(p_role, ''))) not between 2 and 60) then perform private.fail('invalid_signer'); end if;
  select * into v from public.contract_versions where id = p_version;
  if v.id is null or v.id is distinct from private.current_contract(v.audience)
    or not (case when c.id is not null then v.audience = 'company' else v.audience = any (private.contracts_of(p.kinds)) end) then perform private.fail('contract_changed'); end if;
  select email into mail from auth.users where id = auth.uid();
  hash := encode(sha256(convert_to(v.title || E'\n' || v.body, 'UTF8')), 'hex');
  if c.id is not null then
    insert into public.contract_acceptances (version_id, company_id, party_name, party_document, signer_name, signer_role, signer_email, body_hash)
      values (v.id, c.id, c.legal_name, c.cnpj, trim(p_name), trim(p_role), mail, hash) on conflict (version_id, company_id) do nothing;
  else
    insert into public.contract_acceptances (version_id, professional_id, party_name, party_document, signer_name, signer_role, signer_email, body_hash)
      values (v.id, p.id, p.full_name, coalesce(p.business_cnpj, p.cpf), p.full_name, 'Profissional', mail, hash) on conflict (version_id, professional_id) do nothing;
  end if;
end $function$;

-- 4. Mesma pessoa, mesma empresa: dias contratados nos últimos 30 dias.
create function private.recent_days(cid uuid, pid uuid) returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case when m.unit = 'per_day' then s.units else 1 end), 0)::int from public.services s join public.service_modalities m on m.id = s.modality_id
  where s.company_id = cid and s.professional_id = pid and s.starts_at > now() - interval '30 days' and s.status in ('awaiting_pickup', 'in_progress', 'delivered', 'awaiting_payment', 'paid') $$;
create function public.repeat_alerts() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(private.is_ops(), false) then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.days desc, x.professional), '[]') from (
    select p.id professional_id, p.full_name professional, c.id company_id, coalesce(c.trade_name, c.legal_name) company, private.recent_days(c.id, p.id) days
    from (select distinct company_id, professional_id from public.services where professional_id is not null and starts_at > now() - interval '30 days') g
      join public.professionals p on p.id = g.professional_id join public.companies c on c.id = g.company_id where private.recent_days(c.id, p.id) >= 10 limit 50) x);
end $$;

-- 5. Favoritos da empresa.
create table public.company_favorites (
  company_id uuid not null references public.companies (id) on delete cascade,
  professional_id uuid not null references public.professionals (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (company_id, professional_id)
);
create index on public.company_favorites (professional_id);
alter table public.company_favorites enable row level security;
revoke all on public.company_favorites from anon, authenticated;
create function public.set_favorite(p_professional uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare cid uuid;
begin
  select private.my_companies() into cid limit 1;
  -- Só entra na lista quem já se candidatou ou trabalhou para a empresa.
  if cid is null or not exists (select 1 from public.services s left join public.service_applications a on a.service_id = s.id and a.professional_id = p_professional
    where s.company_id = cid and (s.professional_id = p_professional or a.service_id is not null)) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_on then insert into public.company_favorites values (cid, p_professional) on conflict do nothing;
  else delete from public.company_favorites where company_id = cid and professional_id = p_professional; end if;
end $$;
create function public.my_favorites() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare cid uuid;
begin
  select private.my_companies() into cid limit 1;
  if cid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name, 'city', p.city, 'kinds', p.kinds, 'points', private.points(p.id), 'days', private.days_done(p.id), 'trips', private.trips_done(p.id),
    'rating', (select round(avg(w.rating), 1) from public.service_reviews w join public.services o on o.id = w.service_id where o.professional_id = p.id),
    'here', (select count(*) from public.services o where o.professional_id = p.id and o.company_id = cid and o.status in ('awaiting_payment', 'paid'))) order by p.full_name), '[]')
    from public.company_favorites f join public.professionals p on p.id = f.professional_id where f.company_id = cid and p.status = 'approved');
end $$;

CREATE OR REPLACE FUNCTION public.service_candidates(p_service uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services; r jsonb;
begin
  select * into s from public.services where id = p_service;
  if s.id is null or not (private.is_ops() or s.company_id in (select private.my_companies())) then raise exception 'forbidden' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.applied desc, x.favorite desc, x.points desc, x.rating desc nulls last, x.done desc, x.name), '[]') into r from (
    select p.id, p.full_name name, p.city, p.cnh_category cnh, coalesce(a.status = 'applied', false) applied, private.points(p.id) points, exists (select 1 from public.company_favorites f where f.company_id = s.company_id and f.professional_id = p.id) favorite, private.recent_days(s.company_id, p.id) recent_days, private.days_done(p.id) days, private.trips_done(p.id) trips, private.onboarded(p) onboarded, (select coalesce(array_agg(c.course order by c.completed_at) filter (where c.course <> 'integracao'), '{}') from public.course_completions c where c.professional_id = p.id) courses, case when a.status = 'applied' then private.photo_version(p.id) end photo,
      (select round(avg(w.rating), 1) from public.service_reviews w join public.services o on o.id = w.service_id where o.professional_id = p.id) rating,
      (select count(*) from public.services o where o.professional_id = p.id and o.status in ('awaiting_payment', 'paid')) done,
      (select string_agg(t.name || coalesce(' ' || lower(v.body), '') || ', ' || v.capacity_kg || ' kg', ' ou ' order by v.created_at) from public.vehicles v join public.vehicle_types t on t.id = v.vehicle_type_id
        where v.owner_professional_id = p.id and private.vehicle_ok(v, s) and exists (select 1 from public.service_modalities m where m.id = s.modality_id and m.kind = 'freight')) vehicle
    from public.professionals p join public.professional_regions g on g.professional_id = p.id and g.region_id = s.origin_region_id
      left join public.service_applications a on a.service_id = s.id and a.professional_id = p.id
    where p.status = 'approved' and coalesce(a.status, 'applied') not in ('declined', 'withdrawn') and private.eligibility(s, p) is null
    order by coalesce(a.status = 'applied', false) desc, favorite desc, points desc, rating desc nulls last, done desc limit 50) x;
  return r;
end $function$;

-- 6. Proposta de valor maior, só na carga com veículo do motorista e uma vez por carga.
create table public.service_proposals (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id) on delete cascade,
  professional_id uuid not null references public.professionals (id),
  unit_price_cents bigint not null check (unit_price_cents > 0),
  reason text not null check (length(reason) between 5 and 300),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'refused', 'withdrawn')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  unique (service_id, professional_id)
);
create index on public.service_proposals (professional_id);
alter table public.service_proposals enable row level security;
revoke all on public.service_proposals from anon, authenticated;
create trigger audit after insert or update on public.service_proposals for each row execute function private.audit();

-- A composição do preço continua protegida. Só muda ao aceitar ou desfazer uma proposta, sem valor reservado, e fica na auditoria.
create function private.keep_financials() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.service_id = old.service_id and current_setting('mlog.reprice', true) = old.service_id::text and not private.is_reserved(old.service_id) then return new; end if;
  raise exception 'Os valores deste serviço não mudam.' using errcode = 'P0001';
end $$;
drop trigger immutable_rows on public.service_financials;
create trigger immutable_rows before update or delete on public.service_financials for each row execute function private.keep_financials();
create trigger audit after update on public.service_financials for each row execute function private.audit();
create function private.reprice(sid uuid, price bigint) returns void language plpgsql security definer set search_path = '' as $$
declare s public.services; q jsonb;
begin
  update public.services set unit_price_cents = price where id = sid returning * into s;
  q := private.quote(s.modality_id, price, s.units, s.company_id, s.vehicle_type_id, s.origin_region_id, private.month_units(s.company_id));
  perform set_config('mlog.reprice', sid::text, true);
  update public.service_financials set contracted_cents = (q ->> 'contracted_cents')::bigint, fee_cents = (q ->> 'fee_cents')::bigint, professional_cents = (q ->> 'professional_cents')::bigint,
    total_cents = (q ->> 'total_cents')::bigint, rule_snapshot = rule_snapshot || jsonb_build_object('fee', q -> 'fee_rule') where service_id = sid;
  perform set_config('mlog.reprice', '', true);
end $$;
create function public.propose_price(p_service uuid, p_unit_price_cents bigint, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare s public.services; p public.professionals; why text;
begin
  select * into p from public.professionals where id = private.my_professional();
  select * into s from public.services where id = p_service for update;
  if p.id is null or s.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  perform private.require_status(s, 'available', 'negotiating');
  if s.starts_at <= now() or not exists (select 1 from public.service_modalities where id = s.modality_id and kind = 'freight') then perform private.fail('invalid_stage'); end if;
  why := private.eligibility(s, p);
  if why is not null then perform private.fail(why); end if;
  if private.contract_pending('carrier', p.id) then perform private.fail('contract_pending'); end if;
  if p_unit_price_cents is null or p_unit_price_cents <= s.unit_price_cents or p_unit_price_cents > 1000000000 then perform private.fail('proposal_low'); end if;
  if length(trim(coalesce(p_reason, ''))) not between 5 and 300 then perform private.fail('proposal_reason'); end if;
  insert into public.service_proposals (service_id, professional_id, unit_price_cents, reason) values (s.id, p.id, p_unit_price_cents, trim(p_reason)) on conflict do nothing;
  if not found then perform private.fail('proposal_once'); end if;
  perform private.notify_company(s.company_id, s.id, 'Proposta de valor no serviço ' || s.code, p.full_name || ' pediu um valor maior. Veja e responda.');
end $$;
create function public.service_offers(p_service uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s public.services;
begin
  select * into s from public.services where id = p_service;
  if s.id is null or not coalesce(private.is_ops() or s.company_id in (select private.my_companies()), false) then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'name', p.full_name, 'reason', o.reason, 'unit_price_cents', o.unit_price_cents, 'points', private.points(p.id), 'days', private.days_done(p.id), 'trips', private.trips_done(p.id),
      'rating', (select round(avg(w.rating), 1) from public.service_reviews w join public.services v on v.id = w.service_id where v.professional_id = p.id),
      'quote', private.quote(s.modality_id, o.unit_price_cents, s.units, s.company_id, s.vehicle_type_id, s.origin_region_id, private.month_units(s.company_id))) order by o.unit_price_cents, o.created_at), '[]')
    from public.service_proposals o join public.professionals p on p.id = o.professional_id where o.service_id = s.id and o.status = 'pending' and private.eligibility(s, p) is null);
end $$;
create function public.answer_proposal(p_id uuid, p_accept boolean) returns void language plpgsql security definer set search_path = '' as $$
declare o public.service_proposals; s public.services;
begin
  select * into o from public.service_proposals where id = p_id;
  if o.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  s := private.service_for(o.service_id, 'company');
  select * into o from public.service_proposals where id = p_id for update;
  perform private.require_status(s, 'available', 'negotiating');
  if o.status <> 'pending' or p_accept is null then perform private.fail('invalid_stage'); end if;
  update public.service_proposals set status = case when p_accept then 'accepted' else 'refused' end, answered_at = now() where id = o.id;
  if not p_accept then
    perform private.notify_professional(o.professional_id, s.id, 'Proposta não aceita no serviço ' || s.code, 'A carga continua aberta pelo valor publicado, se você quiser se candidatar.');
    return;
  end if;
  update public.services set offer_price_cents = coalesce(offer_price_cents, unit_price_cents) where id = s.id;
  perform private.reprice(s.id, o.unit_price_cents);
  insert into public.service_applications (service_id, professional_id, status) values (s.id, o.professional_id, 'applied') on conflict (service_id, professional_id) do update set status = 'applied';
  perform public.choose_professional(s.id, o.professional_id);
  perform private.notify_professional(o.professional_id, s.id, 'Sua proposta foi aceita no serviço ' || s.code, 'Abra o serviço e confirme com o seu veículo.');
end $$;

CREATE OR REPLACE FUNCTION private.reopen(s services, new_status application_status, why text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.release_hold(s.id);
  update public.service_applications set status = new_status where service_id = s.id and professional_id = s.professional_id;
  update public.services set professional_id = null, vehicle_id = case when exists (select 1 from public.vehicles v where v.id = s.vehicle_id and v.owner_company_id is not null) then vehicle_id end where id = s.id;
  -- O valor maior era só para quem propôs. A carga volta a ser oferecida pelo valor publicado.
  if s.offer_price_cents is not null then
    perform private.reprice(s.id, s.offer_price_cents);
    update public.services set offer_price_cents = null where id = s.id;
  end if;
  perform private.move_service(s.id, case when exists (select 1 from public.service_applications where service_id = s.id and status = 'applied')
    then 'negotiating' else 'available' end::public.service_status, why);
end $function$;

CREATE OR REPLACE FUNCTION public.answer_offer(p_service uuid, p_interested boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services; p public.professionals; why text;
begin
  select * into p from public.professionals where id = private.my_professional();
  select * into s from public.services where id = p_service for update;
  if p.id is null or s.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  perform private.require_status(s, 'available', 'negotiating');
  if s.starts_at <= now() then perform private.fail('invalid_stage'); end if;
  if p_interested then
    why := private.eligibility(s, p);
    if why is not null then perform private.fail(why); end if;
  end if;
  insert into public.service_applications (service_id, professional_id, status) values (s.id, p.id, case when p_interested then 'applied' else 'declined' end::public.application_status)
  on conflict (service_id, professional_id) do update set status = case when p_interested then 'applied'
    when service_applications.status = 'applied' then 'withdrawn' else 'declined' end::public.application_status;
  if not p_interested then update public.service_proposals set status = 'withdrawn', answered_at = now() where service_id = s.id and professional_id = p.id and status = 'pending'; end if;
  perform private.move_service(s.id, case when exists (select 1 from public.service_applications where service_id = s.id and status = 'applied')
    then 'negotiating' else 'available' end::public.service_status);
  if p_interested then perform private.notify_company(s.company_id, s.id, 'Novo candidato no serviço ' || s.code, p.full_name); end if;
end $function$;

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
  select coalesce(jsonb_agg(private.service_card(s) || jsonb_build_object('application', a.status, 'proposal', (select jsonb_build_object('status', o.status, 'unit_price_cents', o.unit_price_cents) from public.service_proposals o where o.service_id = s.id and o.professional_id = p.id)) order by coalesce(a.status in ('declined', 'withdrawn'), false), s.starts_at, s.id), '[]') into r
  from public.services s left join public.service_applications a on a.service_id = s.id and a.professional_id = p.id
  where s.status in ('available', 'negotiating') and s.starts_at > now() and (p_id is null or s.id = p_id)
    and s.origin_region_id in (select region_id from public.professional_regions where professional_id = p.id)
    and private.eligibility(s, p) is null;
  return r;
end $function$;

CREATE OR REPLACE FUNCTION public.company_home()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid; r jsonb;
begin
  select private.my_companies() into cid limit 1;
  if cid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select jsonb_build_object(
    'open', count(*) filter (where s.status not in ('awaiting_payment', 'paid', 'cancelled')),
    'running', count(*) filter (where s.status = 'in_progress'),
    'late', count(*) filter (where private.is_late(s)),
    'done_month', count(*) filter (where s.status in ('awaiting_payment', 'paid') and s.starts_at >= date_trunc('month', now() at time zone 'America/Bahia') at time zone 'America/Bahia'),
    'choose', coalesce(jsonb_agg(private.service_card(s) || jsonb_build_object('candidates', a.n) order by s.starts_at) filter (where s.status in ('available', 'negotiating') and a.n > 0 and s.starts_at > now()), '[]'),
    'proposals', coalesce(jsonb_agg(private.service_card(s)) filter (where s.status in ('available', 'negotiating') and s.starts_at > now() and exists (select 1 from public.service_proposals o where o.service_id = s.id and o.status = 'pending')), '[]'),
    'confirm', coalesce(jsonb_agg(private.service_card(s) order by s.due_at) filter (where s.status = 'delivered'), '[]'),
    'review', coalesce(jsonb_agg(private.service_card(s) || jsonb_build_object('professional', p.full_name) order by s.due_at desc) filter (where s.status in ('awaiting_payment', 'paid') and s.due_at > now() - interval '30 days' and not exists (select 1 from public.service_reviews w where w.service_id = s.id)), '[]'),
    'next', coalesce(jsonb_agg(private.service_card(s) || jsonb_build_object('professional', p.full_name) order by s.starts_at) filter (where s.status not in ('delivered', 'awaiting_payment', 'paid', 'cancelled') and s.due_at >= now() and s.starts_at < now() + interval '14 days'), '[]'),
    'occurrences', (select count(*) from public.service_occurrences o join public.services v on v.id = o.service_id where v.company_id = cid and o.resolved_at is null)) into r
  from public.services s left join public.professionals p on p.id = s.professional_id
    cross join lateral (select count(*)::int n from public.service_applications x where x.service_id = s.id and x.status = 'applied') a
  where s.company_id = cid;
  return r;
end $function$;

CREATE OR REPLACE FUNCTION public.service_view(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services; f public.service_financials; owner boolean; money boolean; agreed boolean; r jsonb;
begin
  if not coalesce(private.can_see_service(p_id), false) then return null; end if;
  select * into strict s from public.services where id = p_id;
  select * into f from public.service_financials where service_id = p_id;
  owner := s.company_id in (select private.my_companies());
  money := owner or private.has_role('admin', 'finance');
  agreed := s.status in ('awaiting_pickup', 'in_progress', 'delivered', 'awaiting_payment', 'paid') or private.is_staff();
  select private.service_card(s) || jsonb_build_object(
    'company_id', s.company_id, 'professional_id', s.professional_id, 'created_at', s.created_at, 'invoice', s.professional_invoice,
    'fee_cents', case when money then f.fee_cents end, 'total_cents', case when money then f.total_cents end,
    'free_cancel_hours', f.rule_snapshot #> '{commercial,free_cancel_hours}', 'late_cancel_bp', case when owner or private.is_staff() then f.rule_snapshot #> '{commercial,late_cancel_bp}' end,
    'release_days', f.rule_snapshot #> '{commercial,release_days}', 'requires_invoice', f.rule_snapshot #> '{commercial,requires_invoice}',
    'requires_ciot', m.requires_ciot, 'ciot', k.ciot, 'toll_voucher', k.toll_voucher, 'insurer', k.insurer, 'policy', k.policy, 'offer_price_cents', s.offer_price_cents,
    'favorite', case when owner and s.professional_id is not null then exists (select 1 from public.company_favorites x where x.company_id = s.company_id and x.professional_id = s.professional_id) end, 'payment', case when s.status <> 'cancelled' then private.payment_status(null, 'service', s.id) end,
    'released', exists (select 1 from public.ledger_transactions where service_id = s.id and kind = 'release'),
    'company_contact', case when agreed then jsonb_build_object('name', c.contact_name, 'phone', c.phone) end,
    'professional', case when p.id is not null then jsonb_build_object('name', p.full_name, 'phone', case when agreed then p.phone end, 'cnh', p.cnh_category, 'photo', private.photo_version(p.id)) end,
    'plate', case when agreed then v.plate end, 'rating', w.rating, 'rating_comment', w.comment,
    'history', (select coalesce(jsonb_agg(jsonb_build_object('to', h.to_status, 'reason', h.reason, 'at', h.changed_at) order by h.id), '[]') from public.service_status_history h where h.service_id = s.id),
    'proofs', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'receiver', x.receiver_name, 'at', x.created_at) order by x.created_at), '[]') from public.service_proofs x where x.service_id = s.id),
    'occurrences', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'severity', x.severity, 'description', x.description, 'resolution', x.resolution, 'at', x.created_at, 'kind', x.kind, 'category', x.category, 'happened_at', x.happened_at, 'place', x.place, 'injured', x.injured, 'police_report', x.police_report,
      'fine_number', x.fine_number, 'amount_cents', x.amount_cents, 'due_on', x.due_on, 'files', (select coalesce(jsonb_agg(y.id order by y.created_at), '[]') from public.occurrence_files y where y.occurrence_id = x.id)) order by x.created_at), '[]') from public.service_occurrences x where x.service_id = s.id and private.can_see_occurrence(x.id))) into r
  from public.service_modalities m join public.companies c on c.id = s.company_id left join public.professionals p on p.id = s.professional_id
    left join public.vehicles v on v.id = s.vehicle_id left join public.service_compliance k on k.service_id = s.id left join public.service_reviews w on w.service_id = s.id
  where m.id = s.modality_id;
  return r;
end $function$;

-- 7. Recuperação de senha pelo CPF. O e-mail nunca é revelado e a resposta é sempre a mesma.
create table private.cpf_recoveries (id bigint generated always as identity primary key, cpf_hash bytea not null, at timestamptz not null default now());
create index on private.cpf_recoveries (cpf_hash, at);
create function public.cpf_recover(p_cpf text) returns void language plpgsql security definer set search_path = '' as $$
declare h bytea := extensions.digest('mlog:' || coalesce(p_cpf, ''), 'sha256'); base text; key text; mail text;
begin
  if coalesce(p_cpf, '') !~ '^[0-9]{11}$' then perform private.fail('invalid_cpf'); end if;
  select decrypted_secret into base from vault.decrypted_secrets where name = 'auth_url';
  select decrypted_secret into key from vault.decrypted_secrets where name = 'auth_public_key';
  if base is null or key is null then perform private.fail('recover_unavailable'); end if;
  perform pg_advisory_xact_lock(hashtextextended('cpf_recover', 0));
  delete from private.cpf_recoveries where at < now() - interval '1 day';
  if (select count(*) from private.cpf_recoveries where cpf_hash = h and at > now() - interval '1 hour') >= 3
    or (select count(*) from private.cpf_recoveries where at > now() - interval '1 hour') >= 60 then perform private.fail('too_many_attempts'); end if;
  insert into private.cpf_recoveries (cpf_hash) values (h);
  select a.email into mail from public.professionals p join auth.users a on a.id = p.user_id where p.cpf = p_cpf and a.email_confirmed_at is not null;
  if mail is not null then
    perform net.http_post(url := base || '/recover', body := jsonb_build_object('email', mail), headers := jsonb_build_object('content-type', 'application/json', 'apikey', key), timeout_milliseconds := 15000);
  end if;
end $$;

revoke execute on all functions in schema private from public, anon;
revoke execute on function public.save_antt_rates, public.set_floor_axles, public.check_floors, public.set_load_docs, public.repeat_alerts, public.set_favorite, public.my_favorites, public.propose_price, public.service_offers, public.answer_proposal, public.cpf_recover from public, anon;
grant execute on function public.save_antt_rates, public.set_floor_axles, public.check_floors, public.set_load_docs, public.repeat_alerts, public.set_favorite, public.my_favorites, public.propose_price, public.service_offers, public.answer_proposal to authenticated;
grant execute on function public.cpf_recover to anon, authenticated;
