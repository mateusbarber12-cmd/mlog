-- Ocorrência em rota: o profissional registra pelo celular, com categoria, local, hora e fotos.
-- As ocorrências antigas do tipo "other" não têm categoria e continuam válidas.
alter table public.service_occurrences drop constraint occurrence_category;
alter table public.service_occurrences add constraint occurrence_category check (
  case kind
    when 'claim' then category in ('traffic', 'yard', 'cargo', 'fire', 'theft', 'person', 'other') and happened_at is not null and place is not null and injured is not null
    when 'fine' then category in ('speed', 'parking', 'weight', 'phone', 'belt', 'documents', 'other') and happened_at is not null and place is not null
    else category is null or (category in ('breakdown', 'blocked', 'absent', 'refused', 'address', 'missing', 'waiting', 'other') and happened_at is not null and place is not null)
  end);

CREATE OR REPLACE FUNCTION public.report_incident(p_service uuid, d jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services := private.service_for(p_service, 'any'); r uuid; k text := d ->> 'kind'; at timestamptz; title text;
begin
  if s.professional_id is null or s.status = 'professional_selected' then perform private.fail('invalid_stage'); end if;
  if k is null or k not in ('claim', 'fine', 'other') or coalesce(d ->> 'category', '') not in ('traffic', 'yard', 'cargo', 'fire', 'theft', 'person', 'speed', 'parking', 'weight', 'phone', 'belt', 'documents', 'breakdown', 'blocked', 'absent', 'refused', 'address', 'missing', 'waiting', 'other') then perform private.fail('invalid_category'); end if;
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
  title := case k when 'claim' then 'Sinistro' when 'fine' then 'Infração' else 'Problema na rota' end || ' no serviço ' || s.code;
  if s.company_id not in (select private.my_companies()) then perform private.notify_company(s.company_id, s.id, title, 'Abra o serviço para ver os detalhes.'); end if;
  if s.professional_id is distinct from private.my_professional() then
    insert into public.notifications (user_id, service_id, title, body) select user_id, s.id, title, 'Abra o serviço para ver os detalhes e enviar a sua versão.' from public.professionals where id = s.professional_id and user_id is not null;
  end if;
  return r;
exception when check_violation then perform private.fail('invalid_category'); return null;
end $function$;
