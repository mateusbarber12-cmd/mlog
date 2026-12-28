-- Foto de perfil do profissional: cópia pequena (JPEG quadrado), sem os dados de local que a câmera grava.
create table public.professional_photos (
  professional_id uuid primary key references public.professionals (id) on delete cascade,
  image bytea not null check (octet_length(image) between 500 and 150000 and substring(image from 1 for 3) = '\xffd8ff'::bytea),
  updated_at timestamptz not null default now()
);
-- Sem leitura direta: tudo passa pelas funções abaixo, que conferem quem pede.
alter table public.professional_photos enable row level security;
revoke all on public.professional_photos from anon, authenticated;

/** Muda a cada troca de foto, para o navegador não mostrar a antiga. */
create function private.photo_version(p uuid) returns bigint language sql stable security definer set search_path = '' as $$
  select (extract(epoch from updated_at) * 1000)::bigint from public.professional_photos where professional_id = p $$;

/** A empresa só vê a foto de quem se candidatou ou foi escolhido em um serviço dela. */
create function private.can_see_photo(p uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_staff() or p = private.my_professional()
    or exists (select 1 from public.services s where s.professional_id = p and s.company_id in (select private.my_companies()))
    or exists (select 1 from public.service_applications a join public.services s on s.id = a.service_id where a.professional_id = p and a.status = 'applied' and s.company_id in (select private.my_companies())) $$;

create function public.professional_photo(p_id uuid) returns text language sql stable security definer set search_path = '' as $$
  select encode(image, 'base64') from public.professional_photos where professional_id = p_id and coalesce(private.can_see_photo(p_id), false) $$;

create function public.professional_photo_version(p_id uuid) returns bigint language sql stable security definer set search_path = '' as $$
  select private.photo_version(p_id) where coalesce(private.can_see_photo(p_id), false) $$;

create function public.save_photo(p_image text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.my_professional();
begin
  if me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if length(p_image) > 210000 then perform private.fail('invalid_photo'); end if;
  begin
    insert into public.professional_photos (professional_id, image) values (me, decode(p_image, 'base64'))
      on conflict (professional_id) do update set image = excluded.image, updated_at = clock_timestamp();
  exception when check_violation or not_null_violation or data_exception then perform private.fail('invalid_photo');
  end;
end $$;

/** A própria pessoa apaga quando quiser. A equipe pode remover uma foto inadequada, e a pessoa é avisada. */
create function public.remove_photo(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare mine boolean := coalesce(p_id = private.my_professional(), false);
begin
  if not (mine or private.is_ops()) then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.professional_photos where professional_id = p_id;
  if found and not mine then perform private.notify_professional(p_id, null, 'Sua foto de perfil foi removida', 'Envie outra em Perfil: rosto visível, sozinho e com boa luz.'); end if;
end $$;

/** Conta excluída com histórico: o cadastro mínimo fica, a foto não. */
create function private.drop_photo() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.professional_photos where professional_id = new.id;
  return null;
end $$;
create trigger drop_photo after update of user_id on public.professionals for each row when (old.user_id is not null and new.user_id is null) execute function private.drop_photo();

revoke all on function private.photo_version(uuid), private.can_see_photo(uuid), private.drop_photo(), public.professional_photo(uuid), public.professional_photo_version(uuid), public.save_photo(text), public.remove_photo(uuid) from public, anon, authenticated;
grant execute on function public.professional_photo(uuid), public.professional_photo_version(uuid), public.save_photo(text), public.remove_photo(uuid) to authenticated;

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
    select p.id, p.full_name name, p.city, p.cnh_category cnh, coalesce(a.status = 'applied', false) applied, private.points(p.id) points, private.onboarded(p) onboarded, case when a.status = 'applied' then private.photo_version(p.id) end photo,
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
    'requires_ciot', m.requires_ciot, 'ciot', k.ciot, 'payment', case when s.status <> 'cancelled' then private.payment_status(null, 'service', s.id) end,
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
