-- Sinistros e infrações: categoria, data, local e arquivos. Nada é cobrado nem descontado por aqui.
alter table public.service_occurrences
  add kind text not null default 'other' check (kind in ('claim', 'fine', 'other')),
  add category text,
  add professional_id uuid references public.professionals(id),
  add happened_at timestamptz,
  add place text check (length(place) between 3 and 200),
  add injured boolean,
  add police_report text check (length(police_report) <= 40),
  add fine_number text check (length(fine_number) between 3 and 40),
  add amount_cents bigint check (amount_cents between 1 and 100000000000),
  add due_on date,
  add constraint occurrence_category check (case kind
    when 'claim' then category in ('traffic', 'yard', 'cargo', 'fire', 'theft', 'person', 'other') and happened_at is not null and place is not null and injured is not null
    when 'fine' then category in ('speed', 'parking', 'weight', 'phone', 'belt', 'documents', 'other') and happened_at is not null and place is not null
    else category is null end);
create index on public.service_occurrences (professional_id);
-- A mesma multa não entra duas vezes no mesmo serviço.
create unique index occurrence_fine_once on public.service_occurrences (service_id, upper(fine_number)) where fine_number is not null;

create table public.occurrence_files (
  id uuid primary key default gen_random_uuid(),
  occurrence_id uuid not null references public.service_occurrences(id),
  storage_path text not null unique,
  created_at timestamptz not null default now()
);
create index on public.occurrence_files (occurrence_id);
alter table public.occurrence_files enable row level security;
revoke all on public.occurrence_files from anon, authenticated;
grant select on public.occurrence_files to authenticated;
create trigger audit after insert or update or delete on public.occurrence_files for each row execute function private.audit();

-- Se o serviço troca de profissional, o novo não vê o que aconteceu com o anterior.
create function private.can_see_occurrence(oid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.service_occurrences o join public.services s on s.id = o.service_id where o.id = oid
    and (private.is_staff() or s.company_id in (select private.my_companies())
      or (s.professional_id = private.my_professional() and o.professional_id is null) or o.professional_id = private.my_professional())) $$;
drop policy parties_read on public.service_occurrences;
create policy parties_read on public.service_occurrences for select to authenticated using (private.can_see_occurrence(id));
create policy parties_read on public.occurrence_files for select to authenticated using (private.can_see_occurrence(occurrence_id));

create function private.occurrence_folder(path text, writing boolean) returns boolean language sql stable security definer set search_path = '' as $$
  select split_part(path, '/', 1) = 'occurrence' and exists (select 1 from public.service_occurrences o where o.id::text = split_part(path, '/', 2)
    and private.can_see_occurrence(o.id) and (not writing or (o.resolved_at is null and (private.is_ops() or not private.is_staff())))) $$;
create policy occurrences_insert on storage.objects for insert to authenticated with check (bucket_id = 'documents' and private.occurrence_folder(name, true));
create policy occurrences_read on storage.objects for select to authenticated using (bucket_id = 'documents' and private.occurrence_folder(name, false));

create function public.report_incident(p_service uuid, d jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare s public.services := private.service_for(p_service, 'any'); r uuid; k text := d ->> 'kind'; at timestamptz; title text;
begin
  if s.professional_id is null or s.status = 'professional_selected' then perform private.fail('invalid_stage'); end if;
  if k is null or k not in ('claim', 'fine') or coalesce(d ->> 'category', '') not in ('traffic', 'yard', 'cargo', 'fire', 'theft', 'person', 'speed', 'parking', 'weight', 'phone', 'belt', 'documents', 'other') then perform private.fail('invalid_category'); end if;
  perform private.require_note(d ->> 'description');
  at := nullif(d ->> 'happened_at', '')::timestamptz;
  if at is null or at > now() + interval '5 minutes' or at < s.created_at - interval '1 day' then perform private.fail('invalid_incident_date'); end if;
  if length(trim(coalesce(d ->> 'place', ''))) not between 3 and 200 then perform private.fail('missing_place'); end if;
  if k = 'claim' and d ->> 'injured' is null then perform private.fail('missing_injured'); end if;
  if k = 'fine' and exists (select 1 from public.service_occurrences o where o.service_id = s.id and upper(o.fine_number) = upper(trim(d ->> 'fine_number'))) then perform private.fail('duplicate_fine'); end if;
  insert into public.service_occurrences (service_id, professional_id, kind, category, severity, description, happened_at, place, injured, police_report, fine_number, amount_cents, due_on)
  values (s.id, s.professional_id, k, d ->> 'category', case when k = 'fine' then 'low' when (d ->> 'injured')::boolean then 'high' else 'medium' end, trim(d ->> 'description'), at, trim(d ->> 'place'),
    case when k = 'claim' then (d ->> 'injured')::boolean end, case when k = 'claim' then nullif(trim(d ->> 'police_report'), '') end, case when k = 'fine' then nullif(trim(d ->> 'fine_number'), '') end,
    (nullif(d ->> 'amount_cents', ''))::bigint, case when k = 'fine' then nullif(d ->> 'due_on', '')::date end)
  returning id into r;
  title := case when k = 'claim' then 'Sinistro' else 'Infração' end || ' no serviço ' || s.code;
  if s.company_id not in (select private.my_companies()) then perform private.notify_company(s.company_id, s.id, title, 'Abra o serviço para ver os detalhes.'); end if;
  if s.professional_id is distinct from private.my_professional() then
    insert into public.notifications (user_id, service_id, title, body) select user_id, s.id, title, 'Abra o serviço para ver os detalhes e enviar a sua versão.' from public.professionals where id = s.professional_id and user_id is not null;
  end if;
  return r;
exception when check_violation then perform private.fail('invalid_category'); return null;
end $$;

create function public.attach_occurrence_file(p_occurrence uuid, p_path text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.service_occurrences where id = p_occurrence for update;
  if not coalesce(private.occurrence_folder('occurrence/' || p_occurrence, true), false) then raise exception 'forbidden' using errcode = '42501'; end if;
  perform private.require_file(p_path, 'occurrence/' || p_occurrence);
  if (select count(*) from public.occurrence_files where occurrence_id = p_occurrence) >= 15 then perform private.fail('too_many_files'); end if;
  insert into public.occurrence_files (occurrence_id, storage_path) values (p_occurrence, p_path);
end $$;
revoke all on function public.report_incident(uuid, jsonb), public.attach_occurrence_file(uuid, text), private.can_see_occurrence(uuid), private.occurrence_folder(text, boolean) from public, anon;
grant execute on function public.report_incident(uuid, jsonb), public.attach_occurrence_file(uuid, text), private.can_see_occurrence(uuid), private.occurrence_folder(text, boolean) to authenticated;

CREATE OR REPLACE FUNCTION public.report_occurrence(p_service uuid, p_severity text, p_description text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services := private.service_for(p_service, 'any');
begin
  if s.professional_id is null or s.status = 'professional_selected' then perform private.fail('invalid_stage'); end if;
  perform private.require_note(p_description);
  insert into public.service_occurrences (service_id, professional_id, severity, description) values (s.id, s.professional_id, p_severity, trim(p_description));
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
    'professional', case when p.id is not null then jsonb_build_object('name', p.full_name, 'phone', case when agreed then p.phone end, 'cnh', p.cnh_category) end,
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

CREATE OR REPLACE FUNCTION private.email_occurrence()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.is_staff() then return null; end if;
  perform private.email_staff(case new.kind when 'claim' then 'Sinistro' when 'fine' then 'Infração' else 'Ocorrência' end || ' no serviço ' || (select code from public.services where id = new.service_id), left(new.description, 300), '/admin/servicos/' || new.service_id, 1);
  return null;
end $function$;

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
    union all select storage_path from public.occurrence_files where id = p_id;
  if path is null then perform private.fail('not_found'); end if;
  if private.is_ops() then
    insert into public.audit_log (actor_id, action, table_name, record_id) values (auth.uid(), 'view', 'documents', p_id::text);
  elsif not (private.owns_folder(path) or private.service_folder(path, false) or private.occurrence_folder(path, false)) then raise exception 'forbidden' using errcode = '42501'; end if;
  return path;
end $function$;
