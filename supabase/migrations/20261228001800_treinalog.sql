-- TreinaLog: cursos curtos com perguntas e certificado. O gabarito fica só no banco.
create table public.course_completions (
  professional_id uuid not null references public.professionals (id) on delete cascade,
  course text not null check (course in ('integracao', 'fracionada', 'defensiva', 'nota-fiscal')),
  code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
  completed_at timestamptz not null default now(),
  primary key (professional_id, course)
);
alter table public.course_completions enable row level security;
revoke all on public.course_completions from anon, authenticated;
grant select on public.course_completions to authenticated;
create policy staff_or_self on public.course_completions for select to authenticated
  using ((select private.is_staff()) or professional_id = (select private.my_professional()));

create function private.course_key(p_course text) returns int[] language sql immutable set search_path = '' as $$
  select case p_course when 'fracionada' then '{1,0,2}'::int[] when 'defensiva' then '{2,1,0}'::int[] when 'nota-fiscal' then '{0,2,1}'::int[] end $$;

-- Confere as respostas. Devolve as perguntas erradas ou grava a conclusão. A integração depende das lições.
create function public.complete_course(p_course text, p_answers int[] default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.professionals; key int[] := private.course_key(p_course); wrong int[];
begin
  select * into p from public.professionals where id = private.my_professional();
  if p.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_course = 'integracao' then
    if not coalesce(private.onboarded(p), false) then perform private.fail('course_unfinished'); end if;
  elsif key is null then perform private.fail('course_unfinished');
  else
    select coalesce(array_agg(i order by i), '{}') into wrong from generate_subscripts(key, 1) i where p_answers[i] is distinct from key[i];
    if cardinality(wrong) > 0 then return jsonb_build_object('wrong', wrong); end if;
  end if;
  insert into public.course_completions (professional_id, course) values (p.id, p_course) on conflict do nothing;
  return jsonb_build_object('wrong', '{}'::int[]);
end $$;

-- Conferência pública: quem tem o código vê só nome, curso e data.
create function public.check_certificate(p_code text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', p.full_name, 'course', c.course, 'completed_at', c.completed_at, 'test', p.is_test)
  from public.course_completions c join public.professionals p on p.id = c.professional_id where c.code = upper(p_code) $$;

-- Conta excluída com histórico: os certificados não ficam.
create function private.drop_courses() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.course_completions where professional_id = new.id;
  return null;
end $$;
create trigger drop_courses after update of user_id on public.professionals for each row when (old.user_id is not null and new.user_id is null) execute function private.drop_courses();

revoke all on function private.course_key(text), private.drop_courses(), public.complete_course(text, int[]), public.check_certificate(text) from public, anon, authenticated;
grant execute on function public.complete_course(text, int[]) to authenticated;
grant execute on function public.check_certificate(text) to anon, authenticated;

-- A empresa vê, entre os candidatos, os cursos concluídos.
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
    select p.id, p.full_name name, p.city, p.cnh_category cnh, coalesce(a.status = 'applied', false) applied, private.points(p.id) points, private.days_done(p.id) days, private.trips_done(p.id) trips, private.onboarded(p) onboarded, (select coalesce(array_agg(c.course order by c.completed_at) filter (where c.course <> 'integracao'), '{}') from public.course_completions c where c.professional_id = p.id) courses, case when a.status = 'applied' then private.photo_version(p.id) end photo,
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
