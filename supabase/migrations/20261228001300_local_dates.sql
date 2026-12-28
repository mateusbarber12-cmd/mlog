-- O servidor usa UTC: depois das 21h na Bahia, CURRENT_DATE já é o dia seguinte e a regra nova só valeria amanhã.
alter table public.fee_rules alter column valid_from set default (now() at time zone 'America/Bahia')::date;
alter table public.minimum_rates alter column valid_from set default (now() at time zone 'America/Bahia')::date;
alter table public.professional_vehicles alter column valid_from set default (now() at time zone 'America/Bahia')::date;
