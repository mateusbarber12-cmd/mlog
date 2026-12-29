-- Uma carga pode ser montada para várias cidades. Fica nulo quando é uma só.
alter table public.services add column delivery_cities jsonb;

CREATE OR REPLACE FUNCTION private.publish_one(d jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid := (d ->> 'company_id')::uuid; m public.service_modalities; v public.vehicles; sid uuid; vtype bigint := (d ->> 'vehicle_type_id')::bigint;
  begins timestamptz := (d ->> 'starts_at')::timestamptz; ends timestamptz := (d ->> 'due_at')::timestamptz; n integer := coalesce((d ->> 'units')::int, 1);
  area text := nullif(trim(d ->> 'areas'), ''); wear text[]; wear_note text := nullif(trim(d ->> 'dress_note'), ''); dest text := nullif(trim(d ->> 'destination'), ''); halts integer; limits jsonb; places jsonb; price bigint := (d ->> 'unit_price_cents')::bigint;
begin
  if cid is null or not (private.is_ops() or cid in (select private.my_companies())) then raise exception 'forbidden' using errcode = '42501'; end if;
  perform 1 from public.companies where id = cid and status = 'approved' for update;
  if not found then perform private.fail('company_not_approved'); end if;
  if not public.can_publish(cid) then perform private.fail('not_open'); end if;
  select * into m from public.service_modalities where id = (d ->> 'modality_id')::bigint and active;
  if m.id is null then perform private.fail('invalid_modality'); end if;
  if exists (select 1 from jsonb_each_text(d - 'delivery_cities') where length(value) > 1000) or length(d ->> 'origin') > 200 or length(d ->> 'destination') > 200 then perform private.fail('too_long'); end if;
  if length(trim(coalesce(d ->> 'origin', ''))) < 5 then perform private.fail('missing_origin'); end if;
  if jsonb_typeof(d -> 'dress') = 'array' then select nullif(array_agg(distinct x), '{}') into wear from jsonb_array_elements_text(d -> 'dress') x; end if;
  if not coalesce(wear <@ array['trousers', 'closed_shoes', 'boots', 'vest', 'helmet', 'gloves'], true) or length(wear_note) > 200 then perform private.fail('invalid_dress'); end if;
  -- Sapato fechado e colete refletivo valem para todo serviço. A empresa só acrescenta.
  select array_agg(distinct x order by x) into wear from unnest(coalesce(wear, '{}') || array['closed_shoes', 'vest']) x;
  -- Na carga com veículo do motorista, a entrega é descrita por paradas e bairros.
  if m.kind = 'freight' then
    if coalesce(d ->> 'stops', '') !~ '^[0-9]{1,3}$' or (d ->> 'stops')::int not between 1 and 200 then perform private.fail('invalid_stops'); end if;
    -- Várias cidades: cada uma pode ter os seus bairros. O texto das entregas sai daqui, para todas as telas mostrarem igual.
    if jsonb_typeof(d -> 'delivery_cities') = 'array' and jsonb_array_length(d -> 'delivery_cities') > 1 then
      if jsonb_array_length(d -> 'delivery_cities') > 20 then perform private.fail('invalid_cities'); end if;
      select jsonb_agg(jsonb_build_object('region_id', r.id, 'city', r.city, 'areas', nullif(trim(x.v ->> 'areas'), '')) order by x.i),
        string_agg(r.city || coalesce(': ' || nullif(trim(x.v ->> 'areas'), ''), ''), '; ' order by x.i) into places, area
      from jsonb_array_elements(d -> 'delivery_cities') with ordinality x(v, i) join public.regions r on r.id::text = x.v ->> 'region_id' and r.active;
      if coalesce(jsonb_array_length(places), 0) <> jsonb_array_length(d -> 'delivery_cities') or (select count(distinct x ->> 'region_id') from jsonb_array_elements(places) x) <> jsonb_array_length(places) then perform private.fail('invalid_cities'); end if;
      if length(area) > 1000 then perform private.fail('too_long'); end if;
      if m.unit <> 'per_day' and jsonb_array_length(places) > (d ->> 'stops')::int then perform private.fail('few_stops'); end if;
      d := d || jsonb_build_object('destination_region_id', places -> 0 -> 'region_id');
    end if;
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
    distance_km, dedicated, appointment, fuel, toll, unloading, dress, dress_note, load_kind, cargo, toll_cents, insurance_by, floor_cents, delivery_cities)
  values (cid, m.id, trim(d ->> 'origin'), (d ->> 'origin_region_id')::bigint, dest, nullif(d ->> 'destination_region_id', '')::bigint,
    begins, ends, vtype, v.id, nullif(d ->> 'weight_kg', '')::numeric, nullif(d ->> 'volume_m3', '')::numeric, (d ->> 'unit_price_cents')::bigint, n, nullif(trim(d ->> 'notes'), ''), halts, area,
    case when m.kind = 'freight' then (d ->> 'distance_km')::int end, m.kind = 'freight' and coalesce((d ->> 'dedicated')::boolean, false), case when m.kind = 'freight' then nullif(trim(d ->> 'appointment'), '') end,
    case when m.kind = 'freight' then 'driver' end, case when m.kind = 'freight' then d ->> 'toll' end, case when m.kind = 'freight' then 'driver' end, wear, wear_note,
    case when m.kind = 'freight' then d ->> 'load_kind' end, case when m.kind = 'freight' then d ->> 'cargo' end, case when m.kind = 'freight' and d ->> 'toll' = 'company' then (d ->> 'toll_cents')::bigint end, case when m.kind = 'freight' then d ->> 'insurance_by' end, (limits ->> 'cents')::bigint, places)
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
    'company', coalesce(c.trade_name, c.legal_name), 'origin', s.origin, 'origin_city', o.city, 'destination', s.destination, 'destination_city', case when s.delivery_cities is null then t.city else (s.delivery_cities -> 0 ->> 'city') || case jsonb_array_length(s.delivery_cities) when 2 then ' e ' || (s.delivery_cities -> 1 ->> 'city') else ' e mais ' || jsonb_array_length(s.delivery_cities) - 1 || ' cidades' end end, 'cities', s.delivery_cities,
    'starts_at', s.starts_at, 'due_at', s.due_at, 'vehicle_type', v.name, 'cnh', v.cnh, 'weight_kg', s.weight_kg, 'volume_m3', s.volume_m3,
    'unit_price_cents', s.unit_price_cents, 'units', s.units, 'value_cents', s.unit_price_cents * s.units, 'notes', s.notes, 'stops', s.stops, 'areas', s.areas,
    'distance_km', s.distance_km, 'dedicated', s.dedicated, 'appointment', s.appointment, 'fuel', s.fuel, 'toll', s.toll, 'unloading', s.unloading, 'dress', s.dress, 'dress_note', s.dress_note,
    'load_kind', s.load_kind, 'cargo', s.cargo, 'toll_cents', s.toll_cents, 'insurance_by', s.insurance_by, 'floor_cents', s.floor_cents)
  from public.service_modalities m join public.companies c on c.id = s.company_id join public.regions o on o.id = s.origin_region_id
    left join public.regions t on t.id = s.destination_region_id left join public.vehicle_types v on v.id = s.vehicle_type_id where m.id = s.modality_id $function$;

CREATE OR REPLACE FUNCTION private.service_contract_text(s services)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c public.companies; p public.professionals; m public.service_modalities; g public.contract_settings; freight boolean; pay bigint; owned boolean; t text; dress text; place text;
  at_ constant text := 'DD/MM/YYYY "às" HH24:MI';
begin
  select * into strict c from public.companies where id = s.company_id;
  select * into strict p from public.professionals where id = s.professional_id;
  select * into strict m from public.service_modalities where id = s.modality_id;
  select * into g from public.contract_settings;
  freight := m.kind = 'freight';
  select professional_cents into strict pay from public.service_financials where service_id = s.id;
  select string_agg(case x when 'closed_shoes' then 'sapato fechado' when 'vest' then 'colete refletivo' when 'trousers' then 'calça comprida' when 'boots' then 'botina de segurança' when 'helmet' then 'capacete' when 'gloves' then 'luvas' end, ', ') into dress from unnest(s.dress) x;
  place := (select r.city || '/' || r.state from public.regions r where r.id = s.origin_region_id);
  t := case when c.is_test then E'TESTE, SEM VALIDADE. Este contrato foi gerado por uma conta de teste.\n' else '' end
    || E'1. QUEM SÃO AS PARTES\n1.1. CONTRATANTE: ' || private.one_line(c.legal_name) || ', ' || private.doc_text(c.cnpj) || coalesce(', ' || private.one_line(concat_ws(', ', c.street, c.street_number, c.district, c.city || '/' || c.state)), '') || '.'
    || E'\n1.2. CONTRATADO: ' || private.one_line(p.full_name) || ', ' || private.doc_text(coalesce(p.business_cnpj, p.cpf)) || coalesce(', ' || p.city || '/' || p.state, '') || case when freight and p.rntrc is not null then ', RNTRC ' || p.rntrc else '' end || '.'
    || E'\n1.3. INTERMEDIADORA: ' || coalesce(g.legal_name || ', ' || private.doc_text(g.cnpj), 'Mlog') || ', responsável pela plataforma. Ela aproxima as partes e não executa o serviço.'
    || E'\n\n2. O SERVIÇO\n2.1. Serviço nº ' || s.code || ': ' || m.name || '.'
    || E'\n2.2. Início: ' || to_char(s.starts_at at time zone 'America/Bahia', at_) || '.' || coalesce(' Término previsto: ' || to_char(s.due_at at time zone 'America/Bahia', at_) || '.', '')
    || E'\n2.3. Local: ' || private.one_line(s.origin) || ', ' || place || '.'
    || coalesce(' Destino: ' || private.one_line(case when s.delivery_cities is null then concat_ws(', ', s.destination, (select r.city || '/' || r.state from public.regions r where r.id = s.destination_region_id)) else (select string_agg((x.v ->> 'city') || '/' || r.state, ', ' order by x.i) from jsonb_array_elements(s.delivery_cities) with ordinality x(v, i) join public.regions r on r.id = (x.v ->> 'region_id')::bigint) end) || '.', '')
    || coalesce(' Paradas: ' || s.stops || '.', '') || coalesce(case when s.delivery_cities is null then ' Bairros: ' else ' Entregas: ' end || private.one_line(s.areas) || '.', '')
    || coalesce(E'\n2.4. Tipo de veículo: ' || (select name from public.vehicle_types where id = s.vehicle_type_id) || case when freight then ', do Contratado.' else ', da Contratante.' end, '')
    || E'\n\n3. VALOR E PAGAMENTO\n3.1. A Contratante paga ao Contratado ' || private.brl(s.unit_price_cents) || case m.unit when 'per_day' then ' por diária' when 'per_stop' then ' por entrega' else case when freight then ' pela carga' else ' pelo serviço' end end
    || case when m.unit = 'per_day' then ', por ' || s.units || case when s.units = 1 then ' diária' else ' diárias' end when m.unit = 'per_stop' then ', por ' || s.units || case when s.units = 1 then ' entrega' else ' entregas' end else '' end || '. Total: ' || private.brl(pay) || '.'
    || E'\n3.2. O total sai do saldo reservado pela Contratante e é liberado depois da confirmação do serviço, para a conta indicada pelo Contratado. A taxa da Mlog é paga pela Contratante, por fora, e não é descontada deste valor.'
    || case when freight then E'\n3.3. Combustível, ajudante e descarga ficam por conta do Contratado e já estão no valor.' || case s.toll when 'company' then ' O vale-pedágio de ' || private.brl(s.toll_cents) || ' é fornecido à parte pela Contratante.' when 'none' then ' Não há pedágio informado no trajeto.' else '' end
       else E'\n3.3. O valor já inclui a alimentação e o deslocamento do Contratado até o local de início, salvo se as condições da cláusula 4 disserem o contrário.' end
    || E'\n\n4. CONDIÇÕES DA OFERTA\n4.1. Vestimenta e equipamentos: ' || coalesce(dress, 'sapato fechado, colete refletivo') || coalesce('. ' || private.one_line(s.dress_note), '') || '.'
    || case when freight then E'\n4.2. Carga: ' || concat_ws(', ', case s.load_kind when 'full' then 'lotação' when 'partial' then 'fracionada' end, case s.cargo when 'general' then 'carga geral' when 'neo' then 'neogranel' when 'chilled' then 'frigorificada ou aquecida' when 'bulk' then 'granel sólido' end, case when s.dedicated then 'dedicada' end, s.distance_km || ' km estimados', trim(to_char(s.weight_kg, 'FM999999990')) || ' kg') || '. Agendamento: ' || coalesce(private.one_line(s.appointment), 'sem hora marcada') || '.'
       || case s.insurance_by when 'company' then ' Seguro da carga contratado pela Contratante.' when 'driver' then ' Seguro da carga contratado pelo Contratado.' else '' end else '' end
    || E'\n4.3. Observações da Contratante: ' || coalesce(private.one_line(s.notes), 'nenhuma') || '.'
    || E'\n\n5. REGRAS DO SERVIÇO\n5.1. O Contratado trabalha por conta própria, sem exclusividade, e aceitou esta oferta por escolha dele.'
    || E'\n5.2. O limite é de 12 horas de serviço por dia, já contadas as pausas, com pelo menos 11 horas de descanso entre um dia e outro. Se a lei fixar limite menor, vale a lei.'
    || E'\n5.3. Dias, paradas ou atividades a mais só valem se as duas partes concordarem e registrarem na plataforma.'
    || E'\n5.4. No início e no fim, o Contratado registra o serviço na plataforma e envia o comprovante. Danos, multas e atrasos são registrados com fotos, e quem for apontado como responsável é ouvido antes de qualquer cobrança.'
    || E'\n5.5. Cancelamento, contestação e pagamento seguem os prazos mostrados na página do serviço.'
    || E'\n5.6. Valem também os Termos e Condições de Uso que cada parte aceitou na plataforma.';
  -- Sem carga, a cláusula 4.2 não existe: renumera para não pular.
  if not freight then t := replace(t, E'\n4.3. Observações', E'\n4.2. Observações'); end if;
  return t;
end $function$;

CREATE OR REPLACE FUNCTION public.list_services(p_group text DEFAULT NULL::text, p_status service_status DEFAULT NULL::service_status, p_search text DEFAULT NULL::text, p_region bigint DEFAULT NULL::bigint, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_late boolean DEFAULT false, p_page integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r jsonb; staff boolean := private.is_staff(); me uuid := private.my_professional(); term text := '%' || replace(replace(replace(trim(coalesce(p_search, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  select coalesce(jsonb_agg(card order by starts_at desc, id), '[]') into r from (
    select private.service_card(s) || jsonb_build_object('professional', p.full_name) card, s.starts_at, s.id
    from public.services s join public.companies c on c.id = s.company_id left join public.professionals p on p.id = s.professional_id
    where (staff or s.company_id in (select private.my_companies()) or s.professional_id = me)
      and (p_group is null or (p_group = 'open') = (s.status not in ('awaiting_payment', 'paid', 'cancelled')))
      and (p_status is null or s.status = p_status) and (p_region is null or p_region in (s.origin_region_id, s.destination_region_id) or s.delivery_cities @> jsonb_build_array(jsonb_build_object('region_id', p_region)))
      and (p_from is null or s.starts_at >= p_from::timestamp at time zone 'America/Bahia') and (p_to is null or s.starts_at < (p_to + 1)::timestamp at time zone 'America/Bahia')
      and (not p_late or private.is_late(s))
      and (term = '%%' or s.code::text = trim(p_search) or c.legal_name ilike term or c.trade_name ilike term or (staff and p.full_name ilike term))
    order by s.starts_at desc, s.id limit 21 offset (greatest(p_page, 1) - 1) * 20) x;
  return r;
end $function$;
