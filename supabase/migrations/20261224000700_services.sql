-- Fluxo do serviço: publicar, candidatar, escolher, aceitar, iniciar, entregar, confirmar e liberar.
create function private.notify_company(c uuid, sid uuid, title text, body text default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, service_id, title, body) select user_id, sid, title, body from public.company_members where company_id = c $$;
create function private.notify_professional(p uuid, sid uuid, title text, body text default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, service_id, title, body) select user_id, sid, title, body from public.professionals where id = p and user_id is not null $$;

create function private.move_service(sid uuid, nxt public.service_status, why text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare cur public.service_status;
begin
  select status into cur from public.services where id = sid;
  if cur = nxt then return; end if;
  update public.services set status = nxt where id = sid;
  insert into public.service_status_history (service_id, from_status, to_status, reason) values (sid, cur, nxt, nullif(trim(why), ''));
end $$;

-- Trava o serviço e confere quem está agindo. A operação da MLOG pode agir pelos dois lados.
create function private.service_for(sid uuid, side text) returns public.services
language plpgsql security definer set search_path = '' as $$
declare s public.services;
begin
  select * into s from public.services where id = sid for update;
  if s.id is null or not coalesce(private.is_ops()
    or (side in ('company', 'any') and s.company_id in (select private.my_companies()))
    or (side in ('professional', 'any') and s.professional_id = private.my_professional()), false) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return s;
end $$;
create function private.require_status(s public.services, variadic allowed public.service_status[]) returns void
language plpgsql set search_path = '' as $$
begin if s.status <> all (allowed) then perform private.fail('invalid_stage'); end if; end $$;
create function private.require_note(v text) returns void language plpgsql set search_path = '' as $$
begin if length(trim(coalesce(v, ''))) not between 5 and 500 then perform private.fail('missing_reason'); end if; end $$;

create function private.cnh_ok(category text, needed text) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case when needed = 'A' then category like '%A%' else replace(category, 'A', '') >= needed end, false) $$;

-- Motivo que impede o profissional de fazer o serviço, ou nulo se ele pode.
create function private.eligibility(s public.services, p public.professionals) returns text
language plpgsql stable security definer set search_path = '' as $$
declare m public.service_modalities; last_day date := (coalesce(s.due_at, s.starts_at) at time zone 'America/Bahia')::date;
begin
  select * into strict m from public.service_modalities where id = s.modality_id;
  if p.status <> 'approved' then return 'not_approved'; end if;
  if not (case when m.kind = 'helper_daily' then 'helper' else 'driver' end)::public.professional_kind = any (p.kinds) then return 'wrong_kind'; end if;
  if not exists (select 1 from public.professional_regions where professional_id = p.id and region_id = s.origin_region_id) then return 'wrong_region'; end if;
  if m.kind <> 'helper_daily' then
    if p.cnh_expires_on is null or p.cnh_expires_on < last_day then return 'cnh_expired'; end if;
    if not private.cnh_ok(p.cnh_category, (select cnh from public.vehicle_types where id = s.vehicle_type_id)) then return 'wrong_cnh'; end if;
  end if;
  if m.requires_rntrc and p.rntrc is null then return 'missing_rntrc'; end if;
  if m.kind = 'freight' and not exists (select 1 from public.vehicles where owner_professional_id = p.id and active and vehicle_type_id = s.vehicle_type_id) then
    return 'missing_vehicle';
  end if;
  if exists (select 1 from public.services o where o.professional_id = p.id and o.id <> s.id and o.status in ('awaiting_pickup', 'in_progress')
      and tstzrange(o.starts_at, coalesce(o.due_at, o.starts_at), '[]') && tstzrange(s.starts_at, coalesce(s.due_at, s.starts_at), '[]')) then return 'busy'; end if;
  return null;
end $$;

create function public.publish_service(d jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare cid uuid := (d ->> 'company_id')::uuid; m public.service_modalities; v public.vehicles; sid uuid; vtype bigint := (d ->> 'vehicle_type_id')::bigint;
  begins timestamptz := (d ->> 'starts_at')::timestamptz; ends timestamptz := (d ->> 'due_at')::timestamptz; n integer := coalesce((d ->> 'units')::int, 1);
begin
  if cid is null or not (private.is_ops() or cid in (select private.my_companies())) then raise exception 'forbidden' using errcode = '42501'; end if;
  perform 1 from public.companies where id = cid and status = 'approved' for update;
  if not found then perform private.fail('company_not_approved'); end if;
  select * into m from public.service_modalities where id = (d ->> 'modality_id')::bigint and active;
  if m.id is null then perform private.fail('invalid_modality'); end if;
  if exists (select 1 from jsonb_each_text(d) where length(value) > 1000) or length(d ->> 'origin') > 200 or length(d ->> 'destination') > 200 then perform private.fail('too_long'); end if;
  if length(trim(coalesce(d ->> 'origin', ''))) < 5 then perform private.fail('missing_origin'); end if;
  if m.unit = 'per_service' and (length(trim(coalesce(d ->> 'destination', ''))) < 5 or nullif(d ->> 'destination_region_id', '') is null) then perform private.fail('missing_destination'); end if;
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
    vehicle_type_id, vehicle_id, weight_kg, volume_m3, unit_price_cents, units, notes)
  values (cid, m.id, trim(d ->> 'origin'), (d ->> 'origin_region_id')::bigint, nullif(trim(d ->> 'destination'), ''), nullif(d ->> 'destination_region_id', '')::bigint,
    begins, ends, vtype, v.id, nullif(d ->> 'weight_kg', '')::numeric, nullif(d ->> 'volume_m3', '')::numeric, (d ->> 'unit_price_cents')::bigint, n, nullif(trim(d ->> 'notes'), ''))
  returning id into sid;
  insert into public.service_status_history (service_id, to_status) values (sid, 'available');
  perform private.reserve_service(sid);
  return sid;
end $$;

-- Candidatura ou recusa da oferta.
create function public.answer_offer(p_service uuid, p_interested boolean) returns void
language plpgsql security definer set search_path = '' as $$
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
  perform private.move_service(s.id, case when exists (select 1 from public.service_applications where service_id = s.id and status = 'applied')
    then 'negotiating' else 'available' end::public.service_status);
  if p_interested then perform private.notify_company(s.company_id, s.id, 'Novo candidato no serviço ' || s.code, p.full_name); end if;
end $$;

create function public.choose_professional(p_service uuid, p_professional uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.services := private.service_for(p_service, 'company'); p public.professionals; why text;
begin
  perform private.require_status(s, 'available', 'negotiating');
  if s.starts_at <= now() then perform private.fail('invalid_stage'); end if;
  select * into p from public.professionals where id = p_professional;
  if p.id is null then perform private.fail('not_found'); end if;
  if exists (select 1 from public.service_applications where service_id = s.id and professional_id = p.id and status in ('declined', 'withdrawn')) then perform private.fail('offer_declined'); end if;
  why := private.eligibility(s, p);
  if why is not null then perform private.fail(why); end if;
  insert into public.service_applications (service_id, professional_id, status) values (s.id, p.id, 'invited')
    on conflict (service_id, professional_id) do update set status = 'invited';
  update public.services set professional_id = p.id where id = s.id;
  perform private.move_service(s.id, 'professional_selected');
  perform private.notify_professional(p.id, s.id, 'Você foi escolhido para o serviço ' || s.code, 'Abra o serviço para aceitar ou recusar.');
end $$;

-- Tira o profissional e devolve a oferta à lista.
create function private.reopen(s public.services, new_status public.application_status, why text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.service_applications set status = new_status where service_id = s.id and professional_id = s.professional_id;
  update public.services set professional_id = null, vehicle_id = case when exists (select 1 from public.vehicles v where v.id = s.vehicle_id and v.owner_company_id is not null) then vehicle_id end where id = s.id;
  perform private.move_service(s.id, case when exists (select 1 from public.service_applications where service_id = s.id and status = 'applied')
    then 'negotiating' else 'available' end::public.service_status, why);
end $$;

create function public.answer_choice(p_service uuid, p_accept boolean, p_vehicle uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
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
    if not exists (select 1 from public.vehicles where id = p_vehicle and owner_professional_id = p.id and active and vehicle_type_id = s.vehicle_type_id) then perform private.fail('invalid_vehicle'); end if;
    update public.services set vehicle_id = p_vehicle where id = s.id;
  end if;
  update public.service_applications set status = 'accepted' where service_id = s.id and professional_id = p.id;
  perform private.move_service(s.id, 'awaiting_pickup');
  perform private.notify_company(s.company_id, s.id, p.full_name || ' aceitou o serviço ' || s.code);
end $$;

create function public.start_service(p_service uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.services := private.service_for(p_service, 'professional');
begin
  perform private.require_status(s, 'awaiting_pickup');
  if now() < s.starts_at - interval '12 hours' then perform private.fail('too_early_start'); end if;
  if exists (select 1 from public.service_modalities where id = s.modality_id and requires_ciot)
    and not exists (select 1 from public.service_compliance where service_id = s.id and ciot is not null) then perform private.fail('missing_ciot'); end if;
  perform private.move_service(s.id, 'in_progress');
  perform private.notify_company(s.company_id, s.id, 'Serviço ' || s.code || ' iniciado');
end $$;

create function public.set_ciot(p_service uuid, p_ciot text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_ops();
  if p_ciot !~ '^[0-9]{12,16}$' then perform private.fail('invalid_ciot'); end if;
  insert into public.service_compliance (service_id, ciot, checked_by, checked_at) values (p_service, p_ciot, auth.uid(), now())
    on conflict (service_id) do update set ciot = excluded.ciot, checked_by = excluded.checked_by, checked_at = excluded.checked_at;
end $$;

-- Sem arquivo, só acrescenta erro: a entrega sempre tem comprovante.
create function public.deliver_service(p_service uuid, p_path text, p_receiver text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.services := private.service_for(p_service, 'professional');
begin
  perform private.require_status(s, 'in_progress', 'delivered');
  if length(trim(coalesce(p_receiver, ''))) not between 3 and 120 then perform private.fail('missing_receiver'); end if;
  perform private.require_file(p_path, 'service/' || s.id);
  insert into public.service_proofs (service_id, storage_path, receiver_name) values (s.id, p_path, trim(p_receiver));
  if s.status = 'in_progress' then
    perform private.move_service(s.id, 'delivered');
    perform private.notify_company(s.company_id, s.id, 'Serviço ' || s.code || ' concluído', 'Confira o comprovante e confirme.');
  end if;
end $$;

create function public.confirm_delivery(p_service uuid, p_rating integer, p_comment text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.services := private.service_for(p_service, 'company'); own boolean := s.company_id in (select private.my_companies());
begin
  perform private.require_status(s, 'delivered');
  if own then
    if p_rating is null or p_rating not between 1 and 5 then perform private.fail('missing_rating'); end if;
    insert into public.service_reviews (service_id, rating, comment) values (s.id, p_rating, nullif(trim(left(p_comment, 500)), ''));
  else perform private.require_note(p_comment); end if;
  perform private.confirm_service(s.id);
  perform private.move_service(s.id, 'awaiting_payment', case when not own then 'Confirmado pela MLOG: ' || p_comment end);
  perform private.notify_professional(s.professional_id, s.id, 'Serviço ' || s.code || ' confirmado', 'Informe a nota fiscal, se for exigida, para liberar o valor.');
end $$;

create function public.cancel_service(p_service uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.services := private.service_for(p_service, 'company'); own boolean := s.company_id in (select private.my_companies());
begin
  perform private.require_note(p_reason);
  if own then perform private.require_status(s, 'available', 'negotiating', 'professional_selected', 'awaiting_pickup');
  else perform private.require_status(s, 'available', 'negotiating', 'professional_selected', 'awaiting_pickup', 'in_progress', 'delivered'); end if;
  -- Multa só depois do aceite: quem foi apenas escolhido ainda não assumiu o serviço.
  if s.status = 'professional_selected' then update public.services set professional_id = null where id = s.id; end if;
  perform private.cancel_service(s.id, own);
  if s.professional_id is not null then perform private.notify_professional(s.professional_id, s.id, 'Serviço ' || s.code || ' cancelado', p_reason); end if;
  if not own then perform private.notify_company(s.company_id, s.id, 'Serviço ' || s.code || ' cancelado pela MLOG', p_reason); end if;
  perform private.move_service(s.id, 'cancelled', p_reason);
end $$;

create function public.leave_service(p_service uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.services := private.service_for(p_service, 'professional');
begin
  perform private.require_status(s, 'awaiting_pickup');
  perform private.require_note(p_reason);
  perform private.notify_company(s.company_id, s.id, 'O profissional desistiu do serviço ' || s.code, p_reason);
  perform private.reopen(s, 'withdrawn', 'Desistência: ' || p_reason);
end $$;

create function public.report_occurrence(p_service uuid, p_severity text, p_description text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.services := private.service_for(p_service, 'any');
begin
  if s.professional_id is null or s.status = 'professional_selected' then perform private.fail('invalid_stage'); end if;
  perform private.require_note(p_description);
  insert into public.service_occurrences (service_id, severity, description) values (s.id, p_severity, trim(p_description));
end $$;
create function public.resolve_occurrence(p_id uuid, p_resolution text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_ops(); perform private.require_note(p_resolution);
  update public.service_occurrences set resolution = trim(p_resolution), resolved_at = now() where id = p_id and resolved_at is null;
  if not found then perform private.fail('invalid_stage'); end if;
end $$;

create function public.set_invoice(p_service uuid, p_number text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.services := private.service_for(p_service, 'professional');
begin
  perform private.require_status(s, 'delivered', 'awaiting_payment');
  if exists (select 1 from public.ledger_transactions where service_id = s.id and kind = 'release') then perform private.fail('invalid_stage'); end if;
  if length(trim(coalesce(p_number, ''))) not between 1 and 60 then perform private.fail('missing_invoice_number'); end if;
  update public.services set professional_invoice = trim(p_number) where id = s.id;
end $$;
create function public.release_payment(p_service uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.services;
begin
  perform private.require_finance();
  select * into strict s from public.services where id = p_service for update;
  perform private.require_status(s, 'awaiting_payment');
  perform private.release_service(s.id);
  perform private.notify_professional(s.professional_id, s.id, 'Valor do serviço ' || s.code || ' liberado', 'O repasse é o próximo passo.');
end $$;

-- Leituras ---------------------------------------------------------------
create function private.is_late(s public.services) returns boolean language sql stable set search_path = '' as $$
  select (s.status in ('available', 'negotiating', 'professional_selected', 'awaiting_pickup') and s.starts_at < now()) or (s.status = 'in_progress' and s.due_at < now()) $$;

create function private.service_card(s public.services) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'code', s.code, 'status', s.status, 'late', coalesce(private.is_late(s), false), 'modality', m.name, 'kind', m.kind, 'unit', m.unit,
    'company', coalesce(c.trade_name, c.legal_name), 'origin', s.origin, 'origin_city', o.city, 'destination', s.destination, 'destination_city', t.city,
    'starts_at', s.starts_at, 'due_at', s.due_at, 'vehicle_type', v.name, 'cnh', v.cnh, 'weight_kg', s.weight_kg, 'volume_m3', s.volume_m3,
    'unit_price_cents', s.unit_price_cents, 'units', s.units, 'value_cents', s.unit_price_cents * s.units, 'notes', s.notes)
  from public.service_modalities m join public.companies c on c.id = s.company_id join public.regions o on o.id = s.origin_region_id
    left join public.regions t on t.id = s.destination_region_id left join public.vehicle_types v on v.id = s.vehicle_type_id where m.id = s.modality_id $$;

create function public.my_offers(p_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.professionals; r jsonb;
begin
  select * into p from public.professionals where id = private.my_professional();
  if p.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(private.service_card(s) || jsonb_build_object('application', a.status) order by s.starts_at, s.id), '[]') into r
  from public.services s left join public.service_applications a on a.service_id = s.id and a.professional_id = p.id
  where s.status in ('available', 'negotiating') and s.starts_at > now() and (p_id is null or s.id = p_id)
    and s.origin_region_id in (select region_id from public.professional_regions where professional_id = p.id)
    and coalesce(a.status, 'applied') not in ('declined', 'withdrawn') and private.eligibility(s, p) is null;
  return r;
end $$;

create function public.list_services(p_group text default null, p_status public.service_status default null, p_search text default null, p_region bigint default null,
  p_from date default null, p_to date default null, p_late boolean default false, p_page integer default 1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb; staff boolean := private.is_staff(); me uuid := private.my_professional(); term text := '%' || replace(replace(replace(trim(coalesce(p_search, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  select coalesce(jsonb_agg(card order by starts_at desc, id), '[]') into r from (
    select private.service_card(s) || jsonb_build_object('professional', p.full_name) card, s.starts_at, s.id
    from public.services s join public.companies c on c.id = s.company_id left join public.professionals p on p.id = s.professional_id
    where (staff or s.company_id in (select private.my_companies()) or s.professional_id = me)
      and (p_group is null or (p_group = 'open') = (s.status not in ('awaiting_payment', 'paid', 'cancelled')))
      and (p_status is null or s.status = p_status) and (p_region is null or p_region in (s.origin_region_id, s.destination_region_id))
      and (p_from is null or s.starts_at >= p_from::timestamp at time zone 'America/Bahia') and (p_to is null or s.starts_at < (p_to + 1)::timestamp at time zone 'America/Bahia')
      and (not p_late or private.is_late(s))
      and (term = '%%' or s.code::text = trim(p_search) or c.legal_name ilike term or c.trade_name ilike term or (staff and p.full_name ilike term))
    order by s.starts_at desc, s.id limit 21 offset (greatest(p_page, 1) - 1) * 20) x;
  return r;
end $$;

create function public.service_view(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
    'requires_ciot', m.requires_ciot, 'ciot', k.ciot, 'payment', case when s.status <> 'cancelled' then private.payment_status(null, 'service', s.id) end,
    'released', exists (select 1 from public.ledger_transactions where service_id = s.id and kind = 'release'),
    'company_contact', case when agreed then jsonb_build_object('name', c.contact_name, 'phone', c.phone) end,
    'professional', case when p.id is not null then jsonb_build_object('name', p.full_name, 'phone', case when agreed then p.phone end, 'cnh', p.cnh_category) end,
    'plate', case when agreed then v.plate end, 'rating', w.rating, 'rating_comment', w.comment,
    'history', (select coalesce(jsonb_agg(jsonb_build_object('to', h.to_status, 'reason', h.reason, 'at', h.changed_at) order by h.id), '[]') from public.service_status_history h where h.service_id = s.id),
    'proofs', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'receiver', x.receiver_name, 'at', x.created_at) order by x.created_at), '[]') from public.service_proofs x where x.service_id = s.id),
    'occurrences', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'severity', x.severity, 'description', x.description, 'resolution', x.resolution, 'at', x.created_at) order by x.created_at), '[]') from public.service_occurrences x where x.service_id = s.id)) into r
  from public.service_modalities m join public.companies c on c.id = s.company_id left join public.professionals p on p.id = s.professional_id
    left join public.vehicles v on v.id = s.vehicle_id left join public.service_compliance k on k.service_id = s.id left join public.service_reviews w on w.service_id = s.id
  where m.id = s.modality_id;
  return r;
end $$;

-- Candidatos e disponíveis. Sem CPF nem contato: isso só depois do aceite.
create function public.service_candidates(p_service uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.services; r jsonb;
begin
  select * into s from public.services where id = p_service;
  if s.id is null or not (private.is_ops() or s.company_id in (select private.my_companies())) then raise exception 'forbidden' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.applied desc, x.rating desc nulls last, x.done desc, x.name), '[]') into r from (
    select p.id, p.full_name name, p.city, p.cnh_category cnh, coalesce(a.status = 'applied', false) applied,
      (select round(avg(w.rating), 1) from public.service_reviews w join public.services o on o.id = w.service_id where o.professional_id = p.id) rating,
      (select count(*) from public.services o where o.professional_id = p.id and o.status in ('awaiting_payment', 'paid')) done
    from public.professionals p join public.professional_regions g on g.professional_id = p.id and g.region_id = s.origin_region_id
      left join public.service_applications a on a.service_id = s.id and a.professional_id = p.id
    where p.status = 'approved' and coalesce(a.status, 'applied') not in ('declined', 'withdrawn') and private.eligibility(s, p) is null
    order by coalesce(a.status = 'applied', false) desc, rating desc nulls last, done desc limit 50) x;
  return r;
end $$;

create function public.professional_score(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(private.is_staff() or p_id = private.my_professional(), false) then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select jsonb_build_object('done', count(*) filter (where s.status in ('awaiting_payment', 'paid')), 'rating', round(avg(w.rating), 1), 'reviews', count(w.rating),
    'left', (select count(*) from public.service_applications a join public.service_status_history h on h.service_id = a.service_id and h.reason like 'Desistência:%' where a.professional_id = p_id and a.status = 'withdrawn'))
    from public.services s left join public.service_reviews w on w.service_id = s.id where s.professional_id = p_id);
end $$;

create function public.read_notifications() returns void language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null $$;

-- Comprovantes: pasta service/<id>. O profissional do serviço envia; as partes leem.
create function private.service_folder(path text, writing boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select split_part(path, '/', 1) = 'service' and exists (select 1 from public.services s where s.id::text = split_part(path, '/', 2)
    and case when writing then s.professional_id = private.my_professional() and s.status in ('in_progress', 'delivered') else private.can_see_service(s.id) end) $$;
create policy proofs_read on storage.objects for select to authenticated using (bucket_id = 'documents' and private.service_folder(name, false));
create policy proofs_insert on storage.objects for insert to authenticated with check (bucket_id = 'documents' and private.service_folder(name, true));
create or replace function public.open_document(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare path text;
begin
  select storage_path into path from public.professional_documents where id = p_id
    union all select storage_path from public.vehicle_documents where id = p_id
    union all select storage_path from public.service_proofs where id = p_id;
  if path is null then perform private.fail('not_found'); end if;
  if private.is_ops() then
    insert into public.audit_log (actor_id, action, table_name, record_id) values (auth.uid(), 'view', 'documents', p_id::text);
  elsif not (private.owns_folder(path) or private.service_folder(path, false)) then raise exception 'forbidden' using errcode = '42501'; end if;
  return path;
end $$;

revoke execute on all functions in schema private from public;
grant execute on function private.service_folder to authenticated;
do $$ declare f text; begin
  foreach f in array array['publish_service', 'answer_offer', 'choose_professional', 'answer_choice', 'start_service', 'set_ciot', 'deliver_service', 'confirm_delivery',
    'cancel_service', 'leave_service', 'report_occurrence', 'resolve_occurrence', 'set_invoice', 'release_payment', 'my_offers', 'list_services', 'service_view',
    'service_candidates', 'professional_score', 'read_notifications'] loop
    execute format('revoke execute on function public.%I from public, anon', f);
    execute format('grant execute on function public.%I to authenticated', f);
  end loop;
end $$;
