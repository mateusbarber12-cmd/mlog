-- Prévia de ofertas para quem ainda está em análise: só o que existe de verdade, sem dizer quem é a empresa nem onde fica.
-- Observações e bairros ficam de fora porque são texto livre e podem identificar a empresa. Também não há número do serviço.
create function public.preview_offers() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p public.professionals; r jsonb;
begin
  select * into p from public.professionals where id = private.my_professional();
  if p.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if p.status <> 'pending' then return '{"cities": 0, "total": 0, "offers": []}'; end if;
  with open as (
    select s.*, m.name modality, m.kind, m.unit, o.city origin_city, t.city destination_city, v.name vehicle_type
    from public.services s join public.service_modalities m on m.id = s.modality_id join public.companies c on c.id = s.company_id
      join public.regions o on o.id = s.origin_region_id left join public.regions t on t.id = s.destination_region_id left join public.vehicle_types v on v.id = s.vehicle_type_id
    where s.status in ('available', 'negotiating') and s.starts_at > now() and c.is_test = p.is_test and m.worker_kind = any (p.kinds)
      and s.origin_region_id in (select region_id from public.professional_regions where professional_id = p.id))
  select jsonb_build_object('cities', (select count(*) from public.professional_regions where professional_id = p.id), 'total', (select count(*) from open),
    'offers', coalesce((select jsonb_agg(jsonb_build_object('modality', x.modality, 'kind', x.kind, 'unit', x.unit, 'origin_city', x.origin_city, 'destination_city', x.destination_city,
      'day', (x.starts_at at time zone 'America/Bahia')::date, 'vehicle_type', x.vehicle_type, 'stops', x.stops, 'distance_km', x.distance_km, 'dedicated', x.dedicated,
      'unit_price_cents', x.unit_price_cents, 'units', x.units, 'value_cents', x.unit_price_cents * x.units) order by x.starts_at, x.id) from (select * from open order by starts_at, id limit 20) x), '[]')) into r;
  return r;
end $$;
revoke all on function public.preview_offers() from public, anon;
grant execute on function public.preview_offers() to authenticated;
