-- Quem criou conta e parou antes de preencher o cadastro. Só a operação vê, para poder ajudar a pessoa.
create function public.unfinished_signups() returns table (id uuid, name text, email text, kind text, confirmed boolean, created_at timestamptz) language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_ops();
  return query select u.id, f.full_name, u.email::text, case when u.raw_user_meta_data ->> 'perfil' = 'empresa' then 'company' else 'professional' end, u.email_confirmed_at is not null, u.created_at
    from auth.users u join public.profiles f on f.id = u.id and f.active
    where u.email is not null and not exists (select 1 from public.staff_roles s where s.user_id = u.id) and not exists (select 1 from public.company_members m where m.user_id = u.id)
      and not exists (select 1 from public.professionals p where p.user_id = u.id)
    order by u.created_at desc, u.id limit 200;
end $$;
revoke execute on function public.unfinished_signups from public, anon;
grant execute on function public.unfinished_signups to authenticated;
