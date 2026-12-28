/** Diárias feitas: soma as diárias de cada serviço confirmado. Um serviço de 5 diárias conta 5. */
create function private.days_done(p uuid) returns int language sql stable security definer set search_path = '' as $$
  select coalesce(sum(s.units), 0)::int from public.services s join public.service_modalities m on m.id = s.modality_id
  where s.professional_id = p and s.status in ('awaiting_payment', 'paid') and m.unit = 'per_day' $$;
/** Viagens e cargas feitas: um serviço por viagem, por carga ou por entrega conta 1. */
create function private.trips_done(p uuid) returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.services s join public.service_modalities m on m.id = s.modality_id
  where s.professional_id = p and s.status in ('awaiting_payment', 'paid') and m.unit <> 'per_day' $$;
revoke all on function private.days_done(uuid), private.trips_done(uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.professional_score(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not coalesce(private.is_staff() or p_id = private.my_professional(), false) then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select jsonb_build_object('points', private.points(p_id), 'days', private.days_done(p_id), 'trips', private.trips_done(p_id), 'done', count(*) filter (where s.status in ('awaiting_payment', 'paid')), 'rating', round(avg(w.rating), 1), 'reviews', count(w.rating),
    'left', (select count(*) from public.service_applications a join public.service_status_history h on h.service_id = a.service_id and h.reason like 'Desistência:%' where a.professional_id = p_id and a.status = 'withdrawn' and h.changed_by = (select user_id from public.professionals where id = p_id)))
    from public.services s left join public.service_reviews w on w.service_id = s.id where s.professional_id = p_id);
end $function$;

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
  select coalesce(jsonb_agg(to_jsonb(x) order by x.applied desc, x.points desc, x.rating desc nulls last, x.done desc, x.name), '[]') into r from (
    select p.id, p.full_name name, p.city, p.cnh_category cnh, coalesce(a.status = 'applied', false) applied, private.points(p.id) points, private.days_done(p.id) days, private.trips_done(p.id) trips, private.onboarded(p) onboarded, case when a.status = 'applied' then private.photo_version(p.id) end photo,
      (select round(avg(w.rating), 1) from public.service_reviews w join public.services o on o.id = w.service_id where o.professional_id = p.id) rating,
      (select count(*) from public.services o where o.professional_id = p.id and o.status in ('awaiting_payment', 'paid')) done,
      (select string_agg(t.name || coalesce(' ' || lower(v.body), '') || ', ' || v.capacity_kg || ' kg', ' ou ' order by v.created_at) from public.vehicles v join public.vehicle_types t on t.id = v.vehicle_type_id
        where v.owner_professional_id = p.id and private.vehicle_ok(v, s) and exists (select 1 from public.service_modalities m where m.id = s.modality_id and m.kind = 'freight')) vehicle
    from public.professionals p join public.professional_regions g on g.professional_id = p.id and g.region_id = s.origin_region_id
      left join public.service_applications a on a.service_id = s.id and a.professional_id = p.id
    where p.status = 'approved' and coalesce(a.status, 'applied') not in ('declined', 'withdrawn') and private.eligibility(s, p) is null
    order by coalesce(a.status = 'applied', false) desc, points desc, rating desc nulls last, done desc limit 50) x;
  return r;
end $function$;

CREATE OR REPLACE FUNCTION public.available_vehicles(p_region bigint DEFAULT NULL::bigint, p_type bigint DEFAULT NULL::bigint, p_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r jsonb; today date := (now() at time zone 'America/Bahia')::date;
begin
  if not (private.is_ops() or exists (select 1 from public.companies where id in (select private.my_companies()) and status = 'approved')) then raise exception 'forbidden' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.points desc, x.rating desc nulls last, x.done desc, x.id), '[]') into r from (
    select v.id, t.id type_id, t.name type, v.body, v.capacity_kg, split_part(p.full_name, ' ', 1) driver, p.city,
      (select count(*) from public.professional_regions g where g.professional_id = p.id) cities, private.points(p.id) points, private.days_done(p.id) days, private.trips_done(p.id) trips,
      (select round(avg(w.rating), 1) from public.service_reviews w join public.services o on o.id = w.service_id where o.professional_id = p.id) rating,
      (select count(*) from public.services o where o.professional_id = p.id and o.status in ('awaiting_payment', 'paid')) done
    from public.vehicles v join public.vehicle_types t on t.id = v.vehicle_type_id and t.active join public.professionals p on p.id = v.owner_professional_id
    where v.active and (private.is_ops() or p.is_test = (select bool_or(is_test) from public.companies where id in (select private.my_companies()))) and p.status = 'approved' and 'carrier' = any (p.kinds) and p.cnh_expires_on >= today and private.cnh_ok(p.cnh_category, t.cnh) and private.has_crlv(v, today)
      and exists (select 1 from public.service_modalities m where m.kind = 'freight' and m.active and (not m.requires_rntrc or p.rntrc is not null))
      and (p_id is null or v.id = p_id) and (p_type is null or t.id = p_type)
      and (p_region is null or exists (select 1 from public.professional_regions g where g.professional_id = p.id and g.region_id = p_region))
    order by points desc, rating desc nulls last, done desc, v.id limit 60) x;
  return r;
end $function$;
