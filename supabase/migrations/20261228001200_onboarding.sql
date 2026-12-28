-- Integração do profissional: lições curtas, com o que cada um já concluiu.
create table public.onboarding_lessons (
  professional_id uuid not null references public.professionals (id) on delete cascade,
  lesson text not null check (lesson in ('mlog', 'candidatura', 'dia', 'seguranca', 'veiculo', 'pagamento', 'pontos')),
  completed_at timestamptz not null default now(),
  primary key (professional_id, lesson)
);
alter table public.onboarding_lessons enable row level security;
revoke all on public.onboarding_lessons from anon, authenticated;
grant select on public.onboarding_lessons to authenticated;
create policy staff_or_self on public.onboarding_lessons for select to authenticated
  using ((select private.is_staff()) or professional_id = (select private.my_professional()));

-- A lição de veículo só vale para quem dirige.
create function private.onboarded(p public.professionals) returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) filter (where lesson <> 'veiculo') = 6 and (not p.kinds && '{driver,carrier}'::public.professional_kind[] or bool_or(lesson = 'veiculo'))
  from public.onboarding_lessons where professional_id = p.id $$;

create function public.complete_lesson(p_lesson text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.my_professional();
begin
  if me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.onboarding_lessons (professional_id, lesson) values (me, p_lesson) on conflict do nothing;
end $$;
revoke all on function private.onboarded(public.professionals), public.complete_lesson(text) from public, anon, authenticated;
grant execute on function public.complete_lesson(text) to authenticated;

-- A empresa vê, entre os candidatos, quem concluiu a integração.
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
    select p.id, p.full_name name, p.city, p.cnh_category cnh, coalesce(a.status = 'applied', false) applied, private.points(p.id) points, private.onboarded(p) onboarded,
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

-- O profissional pode ler e aceitar o contrato logo na entrada, antes da aprovação do cadastro.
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
  if v.id is null or v.id is distinct from private.current_contract(case when c.id is null then 'professional' else 'company' end) then perform private.fail('contract_changed'); end if;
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

-- Depois do aceite, a própria pessoa não troca o CPF que está no contrato. A equipe pode corrigir.
create function private.keep_signed_cpf() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.id = private.my_professional() and exists (select 1 from public.contract_acceptances where professional_id = new.id) then perform private.fail('cpf_signed'); end if;
  return new;
end $$;
create trigger keep_signed_cpf before update of cpf on public.professionals for each row when (old.cpf is distinct from new.cpf) execute function private.keep_signed_cpf();
revoke all on function private.keep_signed_cpf() from public, anon, authenticated;
