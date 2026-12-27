-- Pontos do profissional e avaliação depois da confirmação.
-- 10 pontos por serviço concluído. A nota soma ou tira: 5 estrelas +10, 4 +5, 3 zero, 2 -5, 1 -10. Nunca fica abaixo de zero.
create function private.points(p uuid) returns integer language sql stable security definer set search_path = '' as $$
  select greatest(0, coalesce(sum(10 + coalesce((w.rating - 3) * 5, 0)), 0))::int from public.services s left join public.service_reviews w on w.service_id = s.id
  where s.professional_id = p and s.status in ('awaiting_payment', 'paid') $$;
revoke all on function private.points(uuid) from public, anon, authenticated;

-- Serve para o serviço confirmado pelo prazo ou pela Mlog, que ficou sem nota. Uma nota por serviço, sem troca.
create function public.review_service(p_service uuid, p_rating integer, p_comment text) returns void language plpgsql security definer set search_path = '' as $$
declare s public.services := private.service_for(p_service, 'company');
begin
  if s.company_id not in (select private.my_companies()) then raise exception 'forbidden' using errcode = '42501'; end if;
  perform private.require_status(s, 'awaiting_payment', 'paid');
  if p_rating is null or p_rating not between 1 and 5 then perform private.fail('missing_rating'); end if;
  if exists (select 1 from public.service_reviews where service_id = s.id) then perform private.fail('already_reviewed'); end if;
  insert into public.service_reviews (service_id, rating, comment) values (s.id, p_rating, nullif(trim(left(p_comment, 500)), ''));
end $$;
create function private.notify_rating() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify_professional(s.professional_id, s.id, 'Você recebeu nota ' || new.rating || ' no serviço ' || s.code, new.comment) from public.services s where s.id = new.service_id;
  return null;
end $$;
create trigger notify_rating after insert on public.service_reviews for each row execute function private.notify_rating();

-- Pontos e avaliações da própria pessoa, sem o nome de quem escreveu.
create function public.my_reviews() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p uuid := private.my_professional();
begin
  if p is null then raise exception 'forbidden' using errcode = '42501'; end if;
  return public.professional_score(p) || jsonb_build_object('list', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (
    select s.id, s.code, m.name modality, w.rating, w.comment, w.created_at at from public.service_reviews w join public.services s on s.id = w.service_id join public.service_modalities m on m.id = s.modality_id
    where s.professional_id = p order by w.created_at desc limit 30) x));
end $$;
revoke all on function public.review_service(uuid, integer, text), public.my_reviews(), private.notify_rating() from public, anon, authenticated;
grant execute on function public.review_service(uuid, integer, text), public.my_reviews() to authenticated;

CREATE OR REPLACE FUNCTION public.professional_score(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not coalesce(private.is_staff() or p_id = private.my_professional(), false) then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select jsonb_build_object('points', private.points(p_id), 'done', count(*) filter (where s.status in ('awaiting_payment', 'paid')), 'rating', round(avg(w.rating), 1), 'reviews', count(w.rating),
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
    select p.id, p.full_name name, p.city, p.cnh_category cnh, coalesce(a.status = 'applied', false) applied, private.points(p.id) points,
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
      (select count(*) from public.professional_regions g where g.professional_id = p.id) cities, private.points(p.id) points,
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
    'confirm', coalesce(jsonb_agg(private.service_card(s) order by s.due_at) filter (where s.status = 'delivered'), '[]'),
    'review', coalesce(jsonb_agg(private.service_card(s) || jsonb_build_object('professional', p.full_name) order by s.due_at desc) filter (where s.status in ('awaiting_payment', 'paid') and s.due_at > now() - interval '30 days' and not exists (select 1 from public.service_reviews w where w.service_id = s.id)), '[]'),
    'next', coalesce(jsonb_agg(private.service_card(s) || jsonb_build_object('professional', p.full_name) order by s.starts_at) filter (where s.status not in ('delivered', 'awaiting_payment', 'paid', 'cancelled') and s.due_at >= now() and s.starts_at < now() + interval '14 days'), '[]'),
    'occurrences', (select count(*) from public.service_occurrences o join public.services v on v.id = o.service_id where v.company_id = cid and o.resolved_at is null)) into r
  from public.services s left join public.professionals p on p.id = s.professional_id
    cross join lateral (select count(*)::int n from public.service_applications x where x.service_id = s.id and x.status = 'applied') a
  where s.company_id = cid;
  return r;
end $function$;
