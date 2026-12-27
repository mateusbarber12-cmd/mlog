-- Notificação na tela do celular (Web Push). O banco guarda a fila; o site cifra e envia.

create table private.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  updated_at timestamptz not null default now()
);
create index on private.push_subscriptions (user_id);
create table private.push_items (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  notification_id bigint references public.notifications on delete cascade,
  title text not null, body text, path text not null,
  attempts smallint not null default 0,
  due_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on private.push_items (due_at);
create index on private.push_items (user_id);
create index on private.push_items (notification_id);
alter table private.push_subscriptions enable row level security;
alter table private.push_items enable row level security;

create function private.notice_path(title text, sid uuid) returns text language sql immutable set search_path = '' as $$
  select case when title ~ '(^Nova oferta|^[0-9]+ ofertas novas) para você$' then '/conta/ofertas' when sid is not null then '/conta/servicos/' || sid when title like 'Repasse%' then '/conta/extrato'
    when title like 'Reembolso%' then '/conta/extrato/reembolsos' when title like 'Crédito%' then '/conta/extrato/saldo' when title like 'Contrato%' then '/conta/contrato' else '/conta' end $$;
create or replace function private.email_notification() returns trigger language plpgsql security definer set search_path = '' as $$
declare to_path text := private.notice_path(new.title, new.service_id); offer boolean := to_path = '/conta/ofertas';
begin
  insert into private.email_items (user_id, notification_id, title, body, path, due_at, priority, dedupe)
  values (new.user_id, case when not offer then new.id end, new.title, new.body, to_path, now() + interval '1 minute', case when offer then 3 else 2 end, case when offer then 'offers' end)
  on conflict (user_id, dedupe) where batch_id is null and dedupe is not null do update set title = 'Ofertas novas para você', body = left(private.email_items.body || E'\n' || excluded.body, 1000);
  return null;
end $$;

-- Só acorda o site, sem dados nem chave. Quem chamar o endereço por fora apenas adianta a fila.
create function private.ping_push() returns void language plpgsql security definer set search_path = '' as $$
declare u text;
begin
  if not exists (select 1 from private.push_items where due_at <= now()) then return; end if;
  select decrypted_secret into u from vault.decrypted_secrets where name = 'push_url';
  if u is not null then perform net.http_post(url := u, body := '{}'::jsonb, timeout_milliseconds := 20000); end if;
end $$;
create function private.push_notifications() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into private.push_items (user_id, notification_id, title, body, path)
  select n.user_id, n.id, n.title, n.body, private.notice_path(n.title, n.service_id) from fresh n where exists (select 1 from private.push_subscriptions s where s.user_id = n.user_id);
  if found then perform private.ping_push(); end if;
  return null;
end $$;
create trigger push after insert on public.notifications referencing new table as fresh for each statement execute function private.push_notifications();

-- O aparelho pertence a quem entrou nele por último.
create function public.save_push(p_endpoint text, p_p256dh text, p_auth text) returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); r uuid;
begin
  if not exists (select 1 from public.profiles where id = u and active) then raise exception 'forbidden' using errcode = '42501'; end if;
  if length(p_endpoint) > 1000 or p_endpoint !~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/[^\s@]+$'
    or p_p256dh !~ '^[A-Za-z0-9_-]{87}=?$' or p_auth !~ '^[A-Za-z0-9_-]{22}(==)?$' or p_endpoint is null or p_p256dh is null or p_auth is null then perform private.fail('invalid_device'); end if;
  insert into private.push_subscriptions (user_id, endpoint, p256dh, auth) values (u, p_endpoint, p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, updated_at = now() returning id into r;
  delete from private.push_subscriptions where id in (select id from private.push_subscriptions where user_id = u order by updated_at desc, id offset 5);
  return r;
end $$;
create function public.remove_push(p_id uuid) returns void language sql security definer set search_path = '' as $$
  delete from private.push_subscriptions where id = p_id and user_id = auth.uid() $$;
create function public.test_push() returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if not exists (select 1 from private.push_subscriptions where user_id = u) then perform private.fail('no_device'); end if;
  perform pg_advisory_xact_lock(727002, hashtext(u::text));
  if exists (select 1 from private.push_items where user_id = u and title = 'Notificação de teste' and created_at > now() - interval '30 seconds') then perform private.fail('wait_push'); end if;
  insert into private.push_items (user_id, title, body, path, due_at) values (u, 'Notificação de teste', 'Está funcionando. As novidades da Mlog vão aparecer aqui.', '/conta/avisos', now() + interval '6 seconds');
end $$;

create function private.check_push_key(p_key text) returns void language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'push_key';
  if k is null or p_key is null or extensions.digest(p_key, 'sha256') is distinct from extensions.digest(k, 'sha256') then raise exception 'forbidden' using errcode = '42501'; end if;
end $$;
-- Entrega um lote ao site. O que não for confirmado volta em um minuto, até quatro vezes.
create function public.claim_push(p_key text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform private.check_push_key(p_key);
  delete from private.push_items i where created_at < now() - interval '6 hours' or attempts >= 4 and due_at <= now()
    or exists (select 1 from public.notifications n where n.id = i.notification_id and n.read_at is not null) or not exists (select 1 from private.push_subscriptions s where s.user_id = i.user_id);
  with picked as (select id from private.push_items where due_at <= now() order by due_at, id limit 50 for update skip locked),
  taken as (update private.push_items i set attempts = attempts + 1, due_at = now() + interval '1 minute' from picked where i.id = picked.id returning i.*)
  select coalesce(jsonb_agg(jsonb_build_object('item', t.id, 'device', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'title', t.title, 'body', t.body, 'path', t.path)), '[]') into r
  from taken t join private.push_subscriptions s on s.user_id = t.user_id join public.profiles f on f.id = t.user_id and f.active;
  return r;
end $$;
create function public.finish_push(p_key text, p_items bigint[], p_gone uuid[]) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_push_key(p_key);
  -- O teste fica 30 segundos na fila para limitar repetições; os demais saem na hora.
  update private.push_items set attempts = 4, due_at = now() + interval '30 seconds' where id = any (p_items) and title = 'Notificação de teste';
  delete from private.push_items where id = any (p_items) and title <> 'Notificação de teste';
  delete from private.push_subscriptions where id = any (p_gone);
end $$;

revoke all on function public.save_push(text, text, text), public.remove_push(uuid), public.test_push(), public.claim_push(text), public.finish_push(text, bigint[], uuid[]) from public, anon, authenticated;
grant execute on function public.save_push(text, text, text), public.remove_push(uuid), public.test_push() to authenticated;
grant execute on function public.claim_push(text), public.finish_push(text, bigint[], uuid[]) to anon;
revoke all on function private.notice_path(text, uuid), private.ping_push(), private.push_notifications(), private.check_push_key(text) from public, anon, authenticated;
select cron.schedule('mlog-notificacoes', '* * * * *', 'select private.ping_push()');
