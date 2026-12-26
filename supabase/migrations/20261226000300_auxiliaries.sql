-- Auxiliar de logística e auxiliar de serviços gerais.
-- worker_kind diz qual profissional a modalidade pede. O tipo helper_daily continua sendo "diária sem veículo".
alter table public.service_modalities add column worker_kind public.professional_kind;
update public.service_modalities set worker_kind = case when kind = 'helper_daily' then 'helper' else 'driver' end::public.professional_kind;
alter table public.service_modalities alter column worker_kind set not null,
  add constraint service_modalities_worker_kind_check check ((kind = 'helper_daily') = (worker_kind <> 'driver'));

insert into public.service_modalities (name, kind, worker_kind, unit, requires_rntrc, requires_ciot, active) values
  ('Auxiliar de logística por diária', 'helper_daily', 'logistics', 'per_day', false, false, true),
  ('Auxiliar de serviços gerais por diária', 'helper_daily', 'general_services', 'per_day', false, false, true);

-- Quem envia documentos de ajudante envia os mesmos nas novas funções.
update public.document_types set kinds = kinds || '{logistics,general_services}'::public.professional_kind[] where 'helper' = any (kinds);

create or replace function private.eligibility(s public.services, p public.professionals) returns text
language plpgsql stable security definer set search_path = '' as $$
declare m public.service_modalities; last_day date := (coalesce(s.due_at, s.starts_at) at time zone 'America/Bahia')::date;
begin
  select * into strict m from public.service_modalities where id = s.modality_id;
  if p.status <> 'approved' then return 'not_approved'; end if;
  if not m.worker_kind = any (p.kinds) then return 'wrong_kind'; end if;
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
