-- Avisos por e-mail. Os gatilhos só enfileiram; um agendamento junta os avisos de cada pessoa e envia pelo Resend.
-- Falha no e-mail nunca impede a operação. Sem a chave no Vault (ambiente de teste), nada é enviado.
create extension if not exists pg_net;
create extension if not exists pg_cron;

alter table public.profiles add column email_alerts boolean not null default true;
create function public.set_email_alerts(p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_on is null then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.profiles set email_alerts = p_on where id = auth.uid();
end $$;

create table private.email_batches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  payload jsonb,
  status text not null default 'sending' check (status in ('sending', 'sent', 'failed')),
  attempts int not null default 0,
  request_id bigint,
  requested_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);
create index on private.email_batches (user_id, created_at desc);
create index on private.email_batches (status) where status = 'sending';
create table private.email_items (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  notification_id bigint references public.notifications (id) on delete cascade,
  batch_id uuid references private.email_batches (id) on delete cascade,
  title text not null,
  body text,
  path text not null,
  priority smallint not null default 2, -- 1 urgente, 2 normal, 3 resumo
  dedupe text,
  due_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create unique index on private.email_items (user_id, dedupe) where batch_id is null and dedupe is not null;
create index on private.email_items (due_at) where batch_id is null;
create index on private.email_items (batch_id);
create index on private.email_items (notification_id);
alter table private.email_batches enable row level security;
alter table private.email_items enable row level security;
revoke all on private.email_batches, private.email_items from public, anon, authenticated;

create function private.email_staff(title text, body text, path text, prio int default 2, wait interval default '0', dedupe text default null) returns void
language sql security definer set search_path = '' as $$
  insert into private.email_items (user_id, title, body, path, priority, due_at, dedupe)
  select distinct r.user_id, title, body, path, prio, now() + wait, dedupe from public.staff_roles r where r.role in ('admin', 'operations')
  on conflict (user_id, dedupe) where batch_id is null and dedupe is not null do nothing $$;

-- Todo aviso da plataforma também vai por e-mail, salvo se for lido antes.
create function private.email_notification() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into private.email_items (user_id, notification_id, title, body, path, due_at)
  values (new.user_id, new.id, new.title, new.body, case when new.service_id is not null then '/conta/servicos/' || new.service_id when new.title like 'Repasse%' then '/conta/extrato' else '/conta' end, now() + interval '1 minute');
  return null;
end $$;
create trigger email after insert on public.notifications for each row execute function private.email_notification();

create function private.email_contact() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'outsourcing' then
    perform private.email_staff('Nova cotação de terceirização', concat_ws(', ', new.company_name, new.name, new.city), '/admin/contatos', 1);
  else
    perform private.email_staff(case new.kind::text when 'candidate' then 'Novo candidato no banco de talentos' when 'company' then 'Nova empresa interessada' else 'Novo contato pelo site' end,
      concat_ws(', ', new.company_name, new.name, new.city), '/admin/contatos', 2, interval '15 minutes');
  end if;
  return null;
end $$;
create trigger email after insert on public.contact_requests for each row execute function private.email_contact();

create function private.email_registration() returns trigger language plpgsql security definer set search_path = '' as $$
declare pid uuid; who text;
begin
  if private.is_staff() then return null; end if;
  if tg_table_name = 'companies' then
    perform private.email_staff('Empresa para analisar', new.legal_name, '/admin/empresas/' || new.id, 2, interval '10 minutes', 'company:' || new.id);
  else
    if tg_table_name = 'professionals' then pid := new.id; else pid := new.professional_id; end if;
    select full_name into who from public.professionals where id = pid;
    -- Espera a pessoa terminar de enviar os documentos.
    perform private.email_staff('Cadastro de profissional para analisar', who, '/admin/profissionais/' || pid, 2, interval '30 minutes', 'professional:' || pid);
  end if;
  return null;
end $$;
create trigger email after insert on public.companies for each row execute function private.email_registration();
create trigger email after insert on public.professionals for each row execute function private.email_registration();
create trigger email after insert on public.professional_documents for each row execute function private.email_registration();

create function private.email_occurrence() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_staff() then return null; end if;
  perform private.email_staff('Ocorrência no serviço ' || (select code from public.services where id = new.service_id), left(new.description, 300), '/admin/servicos/' || new.service_id, 1);
  return null;
end $$;
create trigger email after insert on public.service_occurrences for each row execute function private.email_occurrence();

-- Resultado da análise: aparece na plataforma e, por consequência, no e-mail.
create function private.notify_review() returns trigger language plpgsql security definer set search_path = '' as $$
declare t text; b text;
begin
  if new.status = old.status or new.status = 'pending' then return null; end if;
  t := case new.status when 'approved' then 'Cadastro aprovado' when 'rejected' then 'Seu cadastro precisa de ajustes' else 'Cadastro suspenso' end;
  b := case when new.status <> 'approved' then coalesce(new.review_note, 'Abra seu cadastro para ver o motivo.')
    when tg_table_name = 'companies' then 'Você já pode publicar serviços.' else 'Você já pode ver as ofertas das suas cidades.' end;
  if tg_table_name = 'companies' then perform private.notify_company(new.id, null, t, b);
  else perform private.notify_professional(new.id, null, t, b); end if;
  return null;
end $$;
create trigger notify_review after update of status on public.companies for each row execute function private.notify_review();
create trigger notify_review after update of status on public.professionals for each row execute function private.notify_review();
create function private.notify_document() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'rejected' and old.status <> 'rejected' then
    perform private.notify_professional(new.professional_id, null, 'Documento recusado: ' || (select name from public.document_types where id = new.document_type_id), coalesce(new.review_note, 'Envie outro arquivo.'));
  end if;
  return null;
end $$;
create trigger notify_review after update of status on public.professional_documents for each row execute function private.notify_document();

/** Resumo diário: ofertas publicadas nas últimas 24 horas que a pessoa pode aceitar. */
create function private.queue_offer_digest() returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  insert into private.email_items (user_id, title, body, path, priority, dedupe)
  select p.user_id, case count(*) when 1 then '1 oferta nova para você' else count(*) || ' ofertas novas para você' end,
    string_agg(o.line, E'\n' order by o.starts_at) filter (where o.rn <= 5) || case when count(*) > 5 then E'\nVeja todas na plataforma.' else '' end, '/conta/ofertas', 3, 'offers'
  from public.professionals p join public.profiles f on f.id = p.user_id and f.active and f.email_alerts
  cross join lateral (
    select s.starts_at, row_number() over (order by s.starts_at) rn,
      m.name || ' em ' || r.city || ', ' || to_char(s.starts_at at time zone 'America/Bahia', 'DD/MM') || ': R$ ' || replace(to_char(s.unit_price_cents * s.units / 100.0, 'FM999999990.00'), '.', ',') as line
    from public.services s join public.service_modalities m on m.id = s.modality_id join public.regions r on r.id = s.origin_region_id
    where s.status in ('available', 'negotiating') and s.starts_at > now() and s.created_at > now() - interval '24 hours'
      and not exists (select 1 from public.service_applications a where a.service_id = s.id and a.professional_id = p.id)
      and private.eligibility(s, p) is null) o
  where p.status = 'approved' group by p.user_id
  on conflict (user_id, dedupe) where batch_id is null and dedupe is not null do update set title = excluded.title, body = excluded.body, created_at = now();
  get diagnostics n = row_count;
  delete from private.email_items where created_at < now() - interval '90 days';
  delete from private.email_batches where created_at < now() - interval '90 days';
  delete from cron.job_run_details where end_time < now() - interval '3 days';
  return n;
end $$;

create function private.html(t text) returns text language sql immutable set search_path = '' as $$
  select replace(replace(replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'), E'\n', '<br>') $$;

/** Junta até 10 avisos de uma pessoa em um e-mail e devolve o lote. */
create function private.build_email(uid uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare site text := 'https://mlogsolucoes.com.br'; bid uuid; dest text; n int; first_title text; rows text; plain text; staff boolean;
begin
  select email into dest from auth.users where id = uid and email_confirmed_at is not null;
  if dest is null then return null; end if;
  staff := exists (select 1 from public.staff_roles where user_id = uid);
  insert into private.email_batches (user_id) values (uid) returning id into bid;
  update private.email_items set batch_id = bid where id in (select id from private.email_items where user_id = uid and batch_id is null and due_at <= now() order by priority, id limit 10);
  select count(*), (array_agg(title order by priority, id))[1],
    string_agg('<div style="border-top:1px solid #e3e5e7;padding:16px 0"><p style="margin:0;font-weight:bold">' || private.html(title) || '</p>' || case when coalesce(body, '') <> '' then '<p style="margin:6px 0 0">' || private.html(body) || '</p>' else '' end
      || '<p style="margin:10px 0 0"><a href="' || site || path || '" style="color:#b34700;font-weight:bold">Abrir na MLOG</a></p></div>', '' order by priority, id),
    string_agg(title || E'\n' || coalesce(body || E'\n', '') || site || path, E'\n\n' order by priority, id)
    into n, first_title, rows, plain from private.email_items where batch_id = bid;
  update private.email_batches set payload = jsonb_build_object('from', 'MLOG <nao-responda@mlogsolucoes.com.br>', 'to', jsonb_build_array(dest),
    'subject', left(regexp_replace(case when n = 1 then first_title else first_title || ' e mais ' || (n - 1) || case when n = 2 then ' aviso' else ' avisos' end end, '\s+', ' ', 'g'), 150),
    'html', '<div style="font-family:Arial,sans-serif;color:#24282c;max-width:480px;line-height:1.5"><p style="font-size:20px;font-weight:bold;margin:0 0 16px">MLOG</p>' || rows
      || '<p style="border-top:1px solid #e3e5e7;padding-top:16px;color:#5c6369;font-size:13px">Não responda a este e-mail. Para parar de receber, desative em <a href="' || site || case when staff then '/admin' else '/conta/avisos' end || '" style="color:#5c6369">seus avisos</a>.</p></div>',
    'text', plain || E'\n\nPara parar de receber: ' || site || case when staff then '/admin' else '/conta/avisos' end) where id = bid;
  return bid;
end $$;

create function private.post_email(bid uuid, key text) returns void language plpgsql security definer set search_path = '' as $$
declare b private.email_batches;
begin
  select * into b from private.email_batches where id = bid;
  update private.email_batches set attempts = attempts + 1, requested_at = now(), request_id = net.http_post(url := 'https://api.resend.com/emails', body := b.payload,
    headers := jsonb_build_object('content-type', 'application/json', 'authorization', 'Bearer ' || key, 'idempotency-key', bid::text), timeout_milliseconds := 15000) where id = bid;
end $$;

/** A cada minuto: confere os envios anteriores, tenta de novo os que falharam e manda os próximos. */
create function private.send_email_alerts() returns int language plpgsql security definer set search_path = '' as $$
declare key text; r record; sent int := 0; uid uuid;
begin
  if not pg_try_advisory_xact_lock(727001) then return 0; end if;
  for r in select b.id, b.attempts, b.requested_at, h.id as hid, h.status_code, h.error_msg, h.content from private.email_batches b left join net._http_response h on h.id = b.request_id where b.status = 'sending' loop
    if r.status_code between 200 and 299 then update private.email_batches set status = 'sent', payload = null, error = null where id = r.id;
    elsif r.hid is not null and r.status_code between 400 and 499 and r.status_code <> 429 or r.attempts >= 4 and r.requested_at < now() - interval '2 minutes' then
      update private.email_batches set status = 'failed', payload = null, error = left(coalesce(r.status_code::text, '') || ' ' || coalesce(r.error_msg, r.content, 'sem resposta'), 300) where id = r.id;
    end if;
  end loop;
  -- Sai da fila o que já foi lido, envelheceu ou pertence a quem não quer e-mail.
  delete from private.email_items i using public.profiles f where i.batch_id is null and f.id = i.user_id
    and (not f.email_alerts or not f.active or i.created_at < now() - case when i.priority = 3 then interval '20 hours' else interval '3 days' end
      or exists (select 1 from public.notifications n where n.id = i.notification_id and n.read_at is not null));
  select decrypted_secret into key from vault.decrypted_secrets where name = 'resend_api_key';
  if key is null then return 0; end if;
  for r in select id from private.email_batches where status = 'sending' and payload is not null and requested_at < now() - interval '2 minutes' order by created_at limit 2 loop
    perform private.post_email(r.id, key); sent := sent + 1;
  end loop;
  -- O plano gratuito permite 100 por dia: 30 ficam livres para confirmação de cadastro e senha.
  if (select count(*) from private.email_batches where created_at > now() - interval '24 hours') >= 70 then return sent; end if;
  for uid in select i.user_id from private.email_items i join auth.users u on u.id = i.user_id and u.email_confirmed_at is not null
    where i.batch_id is null and i.due_at <= now()
      and not exists (select 1 from private.email_batches b where b.user_id = i.user_id and b.created_at > now() - interval '10 minutes')
      and (select count(*) from private.email_batches b where b.user_id = i.user_id and b.created_at > now() - interval '24 hours') < 20
    group by i.user_id order by min(i.priority), min(i.due_at) limit greatest(0, 2 - sent) loop
    perform private.post_email(private.build_email(uid), key); sent := sent + 1;
  end loop;
  return sent;
end $$;

revoke execute on all functions in schema private from public;
revoke execute on function public.set_email_alerts(boolean) from public, anon;
grant execute on function public.set_email_alerts(boolean) to authenticated;
select cron.schedule('mlog-avisos', '* * * * *', 'select private.send_email_alerts()');
select cron.schedule('mlog-ofertas-do-dia', '0 10 * * *', 'select private.queue_offer_digest()'); -- 7h na Bahia
