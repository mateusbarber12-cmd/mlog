-- Várias cargas de uma vez: a coleta é a mesma e cada carga tem paradas, bairros, peso e valor próprios. Ou todas são publicadas, ou nenhuma.
create function public.publish_loads(p_common jsonb, p_loads jsonb) returns uuid[] language plpgsql security definer set search_path = '' as $$
declare l jsonb; ids uuid[] := '{}';
begin
  if jsonb_typeof(p_loads) is distinct from 'array' or jsonb_array_length(p_loads) not between 1 and 30 then perform private.fail('invalid_loads'); end if;
  if jsonb_array_length(p_loads) > 1 and nullif(p_common ->> 'wanted_vehicle', '') is not null then perform private.fail('invalid_loads'); end if;
  if not exists (select 1 from public.service_modalities where id = (p_common ->> 'modality_id')::bigint and kind = 'freight') then perform private.fail('invalid_modality'); end if;
  for l in select value from jsonb_array_elements(p_loads) loop ids := ids || public.publish_service(p_common || l); end loop;
  return ids;
end $$;

-- Mesma conta da publicação, somando o volume do mês carga a carga.
create function public.quote_loads(p_company uuid, p_modality bigint, p_vehicle_type bigint, p_region bigint, p_units integer, p_prices bigint[]) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare q jsonb; price bigint; n integer := 0; base integer; paid bigint := 0; fee bigint := 0; low boolean := false; floor_price bigint; rule jsonb; mixed boolean := false;
begin
  if p_company is null or not (private.is_staff() or p_company in (select private.my_companies())) then raise exception 'forbidden' using errcode = '42501'; end if;
  if coalesce(cardinality(p_prices), 0) not between 1 and 30 then perform private.fail('invalid_loads'); end if;
  base := private.month_units(p_company);
  foreach price in array p_prices loop
    n := n + p_units;
    q := private.quote(p_modality, price, p_units, p_company, p_vehicle_type, p_region, base + n);
    paid := paid + (q ->> 'contracted_cents')::bigint; fee := fee + (q ->> 'fee_cents')::bigint;
    if (q ->> 'below_minimum')::boolean then low := true; end if;
    floor_price := (q ->> 'minimum_cents')::bigint;
    mixed := mixed or (rule is not null and rule -> 'id' <> q #> '{fee_rule,id}'); rule := q -> 'fee_rule';
  end loop;
  return jsonb_build_object('contracted_cents', paid, 'fee_cents', fee, 'total_cents', paid + fee, 'monthly_units', base + n, 'minimum_cents', floor_price, 'below_minimum', low, 'fee_rule', case when not mixed then rule end);
end $$;
revoke execute on function public.publish_loads, public.quote_loads from public, anon;
grant execute on function public.publish_loads, public.quote_loads to authenticated;
