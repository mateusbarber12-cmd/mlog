-- A chave da conta real do Asaas pode ser guardada pelo painel. Chega aqui já cifrada pelo servidor do site e só volta para ele, em pedido assinado.
alter table public.payment_settings add column live_key_at timestamptz;

create function public.save_partner_key(p_body text, p_signature text) returns void language plpgsql security definer set search_path = '' as $$
declare b jsonb := private.partner_body(p_body, p_signature); v uuid;
begin
  perform private.require_admin();
  if b ->> 'provider' is distinct from 'asaas' or coalesce(b ->> 'sealed', '') !~ '^[A-Za-z0-9+/=]+$' or length(b ->> 'sealed') not between 60 and 2000 then perform private.fail('invalid_partner_key'); end if;
  select id into v from vault.secrets where name = 'asaas_live_key';
  if v is null then perform vault.create_secret(b ->> 'sealed', 'asaas_live_key'); else perform vault.update_secret(v, b ->> 'sealed'); end if;
  update public.payment_settings set live_key_at = now(), updated_at = now() where id;
end $$;
revoke all on function public.save_partner_key(text, text) from public, anon;
grant execute on function public.save_partner_key(text, text) to authenticated;

create function public.partner_key(p_body text, p_signature text) returns text language plpgsql security definer set search_path = '' as $$
declare b jsonb := private.partner_body(p_body, p_signature);
begin
  if b ->> 'provider' is distinct from 'asaas' or b ->> 'purpose' is distinct from 'key' then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select decrypted_secret from vault.decrypted_secrets where name = 'asaas_live_key');
end $$;
revoke all on function public.partner_key(text, text) from public;
grant execute on function public.partner_key(text, text) to anon, authenticated;
