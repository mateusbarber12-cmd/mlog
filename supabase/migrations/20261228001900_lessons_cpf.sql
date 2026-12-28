-- Cursos com aulas: cada aula tem uma pergunta, e a prova final só abre com todas concluídas.
create table public.course_lessons (
  professional_id uuid not null references public.professionals (id) on delete cascade,
  course text not null check (course in ('fracionada', 'nota-fiscal')),
  lesson smallint not null check (lesson > 0),
  completed_at timestamptz not null default now(),
  primary key (professional_id, course, lesson)
);
alter table public.course_lessons enable row level security;
revoke all on public.course_lessons from anon, authenticated;
grant select on public.course_lessons to authenticated;
create policy staff_or_self on public.course_lessons for select to authenticated
  using ((select private.is_staff()) or professional_id = (select private.my_professional()));

create function private.lesson_key(p_course text) returns int[] language sql immutable set search_path = '' as $$
  select case p_course when 'fracionada' then '{1,0,2,0,1}'::int[] when 'nota-fiscal' then '{2,0,1,2}'::int[] end $$;
-- Prova final. Direção defensiva saiu do catálogo; quem já concluiu continua com o certificado válido.
create or replace function private.course_key(p_course text) returns int[] language sql immutable set search_path = '' as $$
  select case p_course when 'fracionada' then '{1,2,0,2,0}'::int[] when 'nota-fiscal' then '{2,1,1,2}'::int[] end $$;

create function public.complete_course_lesson(p_course text, p_lesson int, p_answer int) returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := private.my_professional(); v_right int := (private.lesson_key(p_course))[p_lesson];
begin
  if me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_right is null then perform private.fail('course_unfinished'); end if;
  if p_answer is distinct from v_right then return false; end if;
  insert into public.course_lessons (professional_id, course, lesson) values (me, p_course, p_lesson) on conflict do nothing;
  return true;
end $$;

create or replace function public.complete_course(p_course text, p_answers int[] default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.professionals; key int[] := private.course_key(p_course); wrong int[];
begin
  select * into p from public.professionals where id = private.my_professional();
  if p.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_course = 'integracao' then
    if not coalesce(private.onboarded(p), false) then perform private.fail('course_unfinished'); end if;
  elsif key is null or (select count(*) from public.course_lessons l where l.professional_id = p.id and l.course = p_course) < cardinality(private.lesson_key(p_course)) then
    perform private.fail('course_unfinished');
  else
    select coalesce(array_agg(i order by i), '{}') into wrong from generate_subscripts(key, 1) i where p_answers[i] is distinct from key[i];
    if cardinality(wrong) > 0 then return jsonb_build_object('wrong', wrong); end if;
  end if;
  insert into public.course_completions (professional_id, course) values (p.id, p_course) on conflict do nothing;
  return jsonb_build_object('wrong', '{}'::int[]);
end $$;

create or replace function private.drop_courses() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.course_completions where professional_id = new.id;
  delete from public.course_lessons where professional_id = new.id;
  return null;
end $$;

-- Entrada por CPF. Só devolve o e-mail para quem também sabe a senha, e o limite vale mesmo para CPF que não existe.
create table private.cpf_attempts (cpf_hash bytea not null, at timestamptz not null default now());
create index cpf_attempts_idx on private.cpf_attempts (cpf_hash, at);
create index cpf_attempts_at_idx on private.cpf_attempts (at);
alter table private.cpf_attempts enable row level security;
revoke all on private.cpf_attempts from public, anon, authenticated;

create function public.cpf_sign_in(p_cpf text, p_password text) returns text language plpgsql security definer set search_path = '' as $$
declare h bytea := extensions.digest('mlog:' || coalesce(p_cpf, ''), 'sha256'); u record; v_ok boolean;
begin
  if p_cpf !~ '^[0-9]{11}$' or p_password is null or length(p_password) > 200 then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended('cpf_sign_in:' || p_cpf, 0));
  delete from private.cpf_attempts where at < now() - interval '1 day';
  if (select count(*) from private.cpf_attempts where cpf_hash = h and at > now() - interval '15 minutes') >= 5
    or (select count(*) from private.cpf_attempts where at > now() - interval '15 minutes') >= 300 then perform private.fail('too_many_attempts'); end if;
  select a.email, a.encrypted_password pass into u from public.professionals p join auth.users a on a.id = p.user_id where p.cpf = p_cpf;
  -- Confere sempre, para o tempo de resposta não revelar se o CPF existe.
  v_ok := extensions.crypt(p_password, coalesce(nullif(u.pass, ''), '$2a$10$CwTycUXWue0Thq9StjUM0uJ8.Z6rV0GQe5Tn8qJYfYk1bC5F3l5Wm')) = u.pass;
  if v_ok is true then
    delete from private.cpf_attempts where cpf_hash = h;
    return u.email;
  end if;
  insert into private.cpf_attempts (cpf_hash) values (h);
  return null;
end $$;

revoke all on function private.lesson_key(text), public.complete_course_lesson(text, int, int), public.cpf_sign_in(text, text) from public, anon, authenticated;
grant execute on function public.complete_course_lesson(text, int, int) to authenticated;
grant execute on function public.cpf_sign_in(text, text) to anon, authenticated;
