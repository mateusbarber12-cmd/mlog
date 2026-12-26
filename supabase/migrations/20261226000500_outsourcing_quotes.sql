-- Cotação de terceirização: usa a mesma fila de contatos, com os dados do pedido em colunas próprias.
alter table public.contact_requests
  add column quote_services text[] check (cardinality(quote_services) between 1 and 10),
  add column quote_people int check (quote_people between 1 and 5000),
  add column quote_schedule text check (length(quote_schedule) <= 60),
  add column quote_start text check (length(quote_start) <= 60),
  add constraint contact_requests_quote_check check (kind <> 'outsourcing' or
    (company_name is not null and city is not null and quote_services is not null and quote_people is not null));

create function public.submit_quote_request(
  p_name text, p_email text, p_phone text, p_company_name text, p_city text,
  p_services text[], p_people int, p_schedule text, p_start text, p_message text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.contact_requests
      where lower(email) = lower(trim(p_email)) and created_at > now() - interval '1 hour') >= 3
  or (select count(*) from public.contact_requests where created_at > now() - interval '1 minute') >= 60 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if exists (select 1 from unnest(p_services) x where x is null or length(x) > 60) then
    raise exception 'invalid_services' using errcode = '22023';
  end if;
  insert into public.contact_requests (kind, name, email, phone, company_name, city, message, quote_services, quote_people, quote_schedule, quote_start)
  values ('outsourcing', trim(p_name), lower(trim(p_email)), p_phone, nullif(trim(p_company_name), ''), nullif(trim(p_city), ''),
    nullif(trim(p_message), ''), p_services, p_people, nullif(trim(p_schedule), ''), nullif(trim(p_start), ''));
end $$;
revoke execute on function public.submit_quote_request from public;
grant execute on function public.submit_quote_request to anon, authenticated;
