-- Quantos profissionais aprovados atendem a cidade da empresa. Só números: nenhum nome sai daqui.
create function public.company_region() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c public.companies; g bigint; r jsonb;
begin
  select * into c from public.companies where id in (select private.my_companies()) limit 1;
  if c.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select id into g from public.regions where active and state = c.state and translate(lower(trim(city)), 'áàâãéêíóôõúüç', 'aaaaeeiooouuc') = translate(lower(trim(c.city)), 'áàâãéêíóôõúüç', 'aaaaeeiooouuc') limit 1;
  select jsonb_build_object('city', nullif(trim(c.city), ''), 'served', g is not null,
    'driver', count(*) filter (where 'driver' = any (p.kinds)), 'helper', count(*) filter (where 'helper' = any (p.kinds)), 'carrier', count(*) filter (where 'carrier' = any (p.kinds))) into r
  from public.professionals p where p.status = 'approved' and p.is_test = c.is_test and exists (select 1 from public.professional_regions x where x.professional_id = p.id and x.region_id = g);
  return r;
end $$;
revoke all on function public.company_region() from public, anon;
grant execute on function public.company_region() to authenticated;
