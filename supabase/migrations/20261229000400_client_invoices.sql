-- Nota fiscal que a Mlog emite para a empresa em cada depósito, pelo valor depositado.
-- É emitida fora da plataforma e anexada pelo financeiro.
create table public.client_invoices (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.ledger_transactions,
  company_id uuid not null references public.companies,
  number text not null unique check (char_length(number) between 1 and 60),
  amount_cents bigint not null check (amount_cents > 0),
  storage_path text not null unique,
  replaced_at timestamptz, -- nota trocada por outra: continua no histórico
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
create unique index client_invoices_one_current on public.client_invoices (transaction_id) where replaced_at is null;
create index on public.client_invoices (transaction_id);
create index on public.client_invoices (company_id, created_at desc);
alter table public.client_invoices enable row level security;
revoke all on public.client_invoices from anon, authenticated;
grant select on public.client_invoices to authenticated;
create policy finance_or_member on public.client_invoices for select to authenticated using ((select private.has_role('admin', 'finance')) or company_id in (select private.my_companies()));
create trigger audit after insert or update or delete on public.client_invoices for each row execute function private.audit();

create function private.client_invoice_folder(path text, writing boolean) returns boolean language sql stable security definer set search_path = '' as $$
  select split_part(path, '/', 1) = 'client-invoice' and (private.has_role('admin', 'finance')
    or (not writing and split_part(path, '/', 2) in (select c::text from private.my_companies() c))) $$;
create policy client_invoices_insert on storage.objects for insert to authenticated with check (bucket_id = 'documents' and private.client_invoice_folder(name, true));
create policy client_invoices_read on storage.objects for select to authenticated using (bucket_id = 'documents' and private.client_invoice_folder(name, false));

create function private.deposit(tid uuid) returns table (company_id uuid, amount_cents bigint) language sql stable security definer set search_path = '' as $$
  select a.company_id, e.amount_cents from public.ledger_transactions t join public.ledger_entries e on e.transaction_id = t.id join public.ledger_accounts a on a.id = e.account_id
  where t.id = tid and t.kind = 'deposit' and a.kind = 'company_credit' and e.direction = 'credit' and not exists (select 1 from public.ledger_transactions r where r.reverses_id = t.id) $$;

-- Depósitos confirmados que ainda não têm nota, com os dados da empresa para emitir.
create function public.deposits_to_invoice() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_finance();
  return (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (
    select t.id, t.created_at, d.amount_cents, t.description, c.id company_id, c.legal_name, c.cnpj, c.email, c.street, c.street_number, c.address_extra, c.district, c.city, c.state, c.postal_code, c.is_test or t.simulated is_test
    from public.ledger_transactions t cross join lateral private.deposit(t.id) d join public.companies c on c.id = d.company_id
    where t.kind = 'deposit' and not exists (select 1 from public.client_invoices i where i.transaction_id = t.id) order by t.created_at desc limit 500) x);
end $$;

create function public.record_client_invoice(p_transaction uuid, p_number text, p_path text) returns void language plpgsql security definer set search_path = '' as $$
declare d record; num text := trim(coalesce(p_number, '')); again boolean;
begin
  perform private.require_finance();
  perform 1 from public.ledger_transactions where id = p_transaction for update;
  select * into d from private.deposit(p_transaction);
  if d.company_id is null then perform private.fail('not_found'); end if;
  if length(num) not between 1 and 60 then perform private.fail('missing_invoice_number'); end if;
  if exists (select 1 from public.client_invoices where number = num) then perform private.fail('client_invoice_taken'); end if;
  perform private.require_file(p_path, 'client-invoice/' || d.company_id);
  update public.client_invoices set replaced_at = now() where transaction_id = p_transaction and replaced_at is null;
  again := found;
  insert into public.client_invoices (transaction_id, company_id, number, amount_cents, storage_path) values (p_transaction, d.company_id, num, d.amount_cents, p_path);
  perform private.notify_company(d.company_id, null, case when again then 'Nota fiscal do depósito trocada' else 'Nota fiscal do depósito disponível' end, 'Baixe a nota da Mlog em Carteira, Depósitos.');
end $$;

CREATE OR REPLACE FUNCTION public.open_document(p_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare path text;
begin
  select storage_path into path from public.professional_documents where id = p_id
    union all select storage_path from public.vehicle_documents where id = p_id
    union all select storage_path from public.service_proofs where id = p_id
    union all select storage_path from public.occurrence_files where id = p_id
    union all select storage_path from public.service_invoices where id = p_id
    union all select storage_path from public.client_invoices where id = p_id;
  if path is null then perform private.fail('not_found'); end if;
  if private.is_ops() or (path ~ '^(client-)?invoice/' and private.is_staff()) then
    insert into public.audit_log (actor_id, action, table_name, record_id) values (auth.uid(), 'view', 'documents', p_id::text);
  elsif not (private.owns_folder(path) or private.service_folder(path, false) or private.occurrence_folder(path, false) or private.invoice_folder(path, false) or private.client_invoice_folder(path, false)) then raise exception 'forbidden' using errcode = '42501'; end if;
  return path;
end $function$;

revoke execute on function private.client_invoice_folder, private.deposit from public, anon;
grant execute on function private.client_invoice_folder to authenticated;
revoke execute on function public.record_client_invoice, public.deposits_to_invoice from public, anon;
grant execute on function public.record_client_invoice, public.deposits_to_invoice to authenticated;
