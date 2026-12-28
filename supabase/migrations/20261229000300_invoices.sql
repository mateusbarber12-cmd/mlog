-- Nota fiscal do prestador, emitida para a Mlog: arquivo, número e valor, com conferência do financeiro.
-- services.professional_invoice passa a guardar só o número da nota aprovada, que é o que libera o valor.
create table public.service_invoices (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services,
  number text not null check (char_length(number) between 1 and 60),
  amount_cents bigint not null check (amount_cents > 0),
  storage_path text not null unique,
  status public.review_status not null default 'pending',
  review_note text check (char_length(review_note) <= 500),
  reviewed_by uuid references auth.users on delete set null,
  reviewed_at timestamptz,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
create index on public.service_invoices (service_id, created_at desc);
create unique index service_invoices_one_open on public.service_invoices (service_id) where status <> 'rejected';
alter table public.service_invoices enable row level security;
revoke all on public.service_invoices from anon, authenticated;
grant select on public.service_invoices to authenticated;
-- A nota é da Mlog: a empresa contratante não a vê.
create policy staff_or_owner on public.service_invoices for select to authenticated using ((select private.is_staff())
  or exists (select 1 from public.services s where s.id = service_id and s.professional_id = (select private.my_professional())));
create trigger audit after insert or update or delete on public.service_invoices for each row execute function private.audit();

create function private.invoice_folder(path text, writing boolean) returns boolean language sql stable security definer set search_path = '' as $$
  select split_part(path, '/', 1) = 'invoice' and exists (select 1 from public.services s where s.id::text = split_part(path, '/', 2)
    and case when writing then s.professional_id = private.my_professional() and s.status in ('delivered', 'awaiting_payment') else s.professional_id = private.my_professional() or private.is_staff() end) $$;
create policy invoices_insert on storage.objects for insert to authenticated with check (bucket_id = 'documents' and private.invoice_folder(name, true));
create policy invoices_read on storage.objects for select to authenticated using (bucket_id = 'documents' and private.invoice_folder(name, false));

drop function public.set_invoice(uuid, text);
create function public.submit_invoice(p_service uuid, p_number text, p_amount bigint, p_path text) returns void language plpgsql security definer set search_path = '' as $$
declare s public.services; num text := trim(coalesce(p_number, ''));
begin
  select * into s from public.services where id = p_service for update;
  if s.id is null or s.professional_id is distinct from private.my_professional() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform private.require_status(s, 'delivered', 'awaiting_payment');
  if exists (select 1 from public.ledger_transactions where service_id = s.id and kind = 'release') or exists (select 1 from public.service_invoices where service_id = s.id and status = 'approved') then perform private.fail('invalid_stage'); end if;
  if length(num) not between 1 and 60 then perform private.fail('missing_invoice_number'); end if;
  if p_amount is distinct from (select professional_cents from public.service_financials where service_id = s.id) then perform private.fail('invoice_amount'); end if;
  if exists (select 1 from public.service_invoices i join public.services o on o.id = i.service_id where o.professional_id = s.professional_id and o.id <> s.id and i.status <> 'rejected' and lower(i.number) = lower(num)) then perform private.fail('invoice_taken'); end if;
  perform private.require_file(p_path, 'invoice/' || s.id);
  -- Reenviar antes da conferência troca a nota; a anterior fica no histórico.
  update public.service_invoices set status = 'rejected', review_note = 'Substituída por outro envio' where service_id = s.id and status = 'pending';
  insert into public.service_invoices (service_id, number, amount_cents, storage_path) values (s.id, num, p_amount, p_path);
end $$;

create function public.review_invoice(p_id uuid, p_approve boolean, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare i public.service_invoices; s public.services;
begin
  perform private.require_finance();
  select * into i from public.service_invoices where id = p_id;
  if i.id is null then perform private.fail('not_found'); end if;
  select * into strict s from public.services where id = i.service_id for update;
  select * into strict i from public.service_invoices where id = p_id for update;
  if i.status <> 'pending' or p_approve is null then perform private.fail('invalid_stage'); end if;
  if not p_approve and length(trim(coalesce(p_note, ''))) < 5 then perform private.fail('missing_reason'); end if;
  update public.service_invoices set status = case when p_approve then 'approved' else 'rejected' end::public.review_status, review_note = nullif(trim(p_note), ''), reviewed_by = auth.uid(), reviewed_at = now() where id = i.id;
  if p_approve then
    update public.services set professional_invoice = i.number where id = s.id;
    perform private.notify_professional(s.professional_id, s.id, 'Nota do serviço ' || s.code || ' aprovada', 'Agora o valor segue para a liberação.');
  else
    perform private.notify_professional(s.professional_id, s.id, 'Nota do serviço ' || s.code || ' recusada', 'Motivo: ' || trim(p_note) || '. Envie outra no serviço.');
  end if;
end $$;

-- Empresa real só publica quando a Mlog já pode receber o depósito. Conta de teste publica sempre.
create function public.can_publish(p_company uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.money_mode(is_test) <> 'blocked' from public.companies where id = p_company and (private.is_staff() or id in (select private.my_companies()))), false) $$;

CREATE OR REPLACE FUNCTION public.open_document(p_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare path text;
begin
  select storage_path into path from public.professional_documents where id = p_id
    union all select storage_path from public.vehicle_documents where id = p_id
    union all select storage_path from public.service_proofs where id = p_id
    union all select storage_path from public.occurrence_files where id = p_id
    union all select storage_path from public.service_invoices where id = p_id;
  if path is null then perform private.fail('not_found'); end if;
  if private.is_ops() or (path like 'invoice/%' and private.is_staff()) then
    insert into public.audit_log (actor_id, action, table_name, record_id) values (auth.uid(), 'view', 'documents', p_id::text);
  elsif not (private.owns_folder(path) or private.service_folder(path, false) or private.occurrence_folder(path, false) or private.invoice_folder(path, false)) then raise exception 'forbidden' using errcode = '42501'; end if;
  return path;
end $function$;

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
  if not public.can_publish(cid) then perform private.fail('not_open'); end if;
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

CREATE OR REPLACE FUNCTION public.set_payment_settings(p_partner text, p_manual boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.require_admin();
  if p_manual and length(trim(coalesce(p_partner, ''))) not between 2 and 80 then perform private.fail('missing_partner'); end if;
  if p_manual and not exists (select 1 from public.contract_versions where audience = 'company' and published_at is not null) then perform private.fail('missing_terms'); end if;
  update public.payment_settings set partner_name = nullif(trim(p_partner), ''), manual_enabled = coalesce(p_manual, false), updated_at = now();
end $function$;

revoke execute on function private.invoice_folder from public, anon;
grant execute on function private.invoice_folder to authenticated;
revoke execute on function public.submit_invoice, public.review_invoice, public.can_publish from public, anon;
grant execute on function public.submit_invoice, public.review_invoice, public.can_publish to authenticated;
