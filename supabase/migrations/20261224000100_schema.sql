-- MLOG: estrutura principal.
-- Dinheiro sempre em centavos (bigint). Datas em UTC (timestamptz).

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create type public.staff_role as enum ('admin', 'operations', 'finance');
create type public.registration_status as enum ('pending', 'approved', 'suspended', 'rejected');
create type public.review_status as enum ('pending', 'approved', 'rejected');
create type public.professional_kind as enum ('driver', 'helper');
create type public.modality_kind as enum ('freight', 'driver_daily', 'driver_trip', 'helper_daily');
create type public.pricing_unit as enum ('per_service', 'per_day');
create type public.service_status as enum (
  'available', 'negotiating', 'professional_selected', 'awaiting_pickup', 'in_progress',
  'delivered', 'awaiting_payment', 'paid', 'cancelled');
create type public.application_status as enum ('applied', 'invited', 'accepted', 'declined', 'withdrawn');
create type public.ledger_account_kind as enum (
  'company_credit', 'company_reserved', 'professional_held', 'professional_payable', 'professional_blocked',
  'mlog_fee_revenue', 'mlog_bank');
create type public.ledger_direction as enum ('debit', 'credit');
create type public.contact_kind as enum ('company', 'driver', 'helper', 'other');
create type public.contact_status as enum ('new', 'in_progress', 'closed');

-- Acesso ------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.staff_roles (
  user_id uuid not null references public.profiles on delete cascade,
  role public.staff_role not null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

-- Configuração ------------------------------------------------------------
create table public.regions (
  id bigint generated always as identity primary key,
  city text not null,
  area text,
  state char(2) not null,
  active boolean not null default false,
  unique (city, state)
);
create table public.vehicle_types (
  id bigint generated always as identity primary key,
  name text not null unique,
  cnh text not null default 'B' check (cnh in ('A', 'B', 'C', 'D', 'E')), -- categoria mínima para conduzir
  active boolean not null default true
);
create table public.service_modalities (
  id bigint generated always as identity primary key,
  name text not null unique,
  kind public.modality_kind not null,
  unit public.pricing_unit not null,
  requires_rntrc boolean not null default false,
  requires_ciot boolean not null default false,
  active boolean not null default false
);

-- Empresas ----------------------------------------------------------------
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  legal_name text not null,
  trade_name text,
  cnpj text not null unique check (cnpj ~ '^[A-Z0-9]{12}[0-9]{2}$'), -- aceita o CNPJ alfanumérico
  contact_name text,
  phone text,
  email text,
  postal_code text,
  street text,
  street_number text,
  address_extra text,
  district text,
  city text,
  state char(2),
  status public.registration_status not null default 'pending',
  is_vehicle_partner boolean not null default false,
  credit_limit_cents bigint not null default 0 check (credit_limit_cents >= 0),
  review_note text,
  notes text,
  created_at timestamptz not null default now()
);
create table public.company_members (
  company_id uuid not null references public.companies on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  is_owner boolean not null default false,
  primary key (company_id, user_id)
);
create index on public.company_members (user_id);
create table public.company_contracts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies,
  title text not null,
  terms text,
  valid_from date not null,
  valid_to date,
  check (valid_to is null or valid_to >= valid_from)
);
create index on public.company_contracts (company_id);

-- Profissionais (motoristas e ajudantes) e veículos -----------------------
create table public.professionals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references public.profiles,
  kinds public.professional_kind[] not null check (cardinality(kinds) > 0),
  full_name text not null,
  cpf text not null unique check (cpf ~ '^[0-9]{11}$'),
  phone text,
  email text,
  city text,
  state char(2),
  business_cnpj text check (business_cnpj ~ '^[A-Z0-9]{12}[0-9]{2}$'),
  cnh_number text,
  cnh_category text,
  cnh_expires_on date,
  rntrc text,
  status public.registration_status not null default 'pending',
  review_note text,
  notes text,
  created_at timestamptz not null default now()
);
create table public.document_types (
  id bigint generated always as identity primary key,
  name text not null unique,
  kinds public.professional_kind[] not null,
  has_expiry boolean not null default false,
  required boolean not null default false,
  active boolean not null default true
);
create table public.professional_documents (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professionals,
  document_type_id bigint not null references public.document_types,
  storage_path text not null unique,
  expires_on date,
  status public.review_status not null default 'pending',
  reviewed_by uuid references public.profiles,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now()
);
create index on public.professional_documents (professional_id);
-- Conta indicada pelo próprio profissional. Dados completos só cifrados.
create table public.payment_accounts (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professionals,
  holder_name text not null,
  holder_relation text not null default 'self'
    check (holder_relation in ('self', 'spouse', 'partner', 'relative')),
  details_encrypted bytea not null,
  masked text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index on public.payment_accounts (professional_id) where active;
create table public.professional_regions (
  professional_id uuid references public.professionals on delete cascade,
  region_id bigint references public.regions,
  primary key (professional_id, region_id)
);
create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  vehicle_type_id bigint not null references public.vehicle_types,
  plate text not null unique check (plate ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  capacity_kg integer check (capacity_kg > 0),
  owner_professional_id uuid references public.professionals,
  owner_company_id uuid references public.companies,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (num_nonnulls(owner_professional_id, owner_company_id) = 1)
);
create index on public.vehicles (owner_professional_id);
create index on public.vehicles (owner_company_id);
create table public.professional_vehicles (
  professional_id uuid references public.professionals on delete cascade,
  vehicle_id uuid references public.vehicles on delete cascade,
  valid_from date not null default current_date,
  valid_to date,
  primary key (professional_id, vehicle_id)
);
create table public.vehicle_documents (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles,
  kind text not null,
  storage_path text not null unique,
  expires_on date,
  status public.review_status not null default 'pending',
  reviewed_by uuid references public.profiles,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now()
);
create index on public.vehicle_documents (vehicle_id);

-- Preço: piso por atividade e taxa ----------------------------------------
create table public.minimum_rates (
  id bigint generated always as identity primary key,
  modality_id bigint not null references public.service_modalities,
  vehicle_type_id bigint references public.vehicle_types,
  region_id bigint references public.regions,
  minimum_cents bigint not null check (minimum_cents > 0),
  valid_from date not null default current_date,
  valid_to date
);
-- Regra mais específica vence: contrato, empresa, modalidade, padrão.
-- Faixa mensal opcional: taxa menor para quem contrata mais dias no mês.
create table public.fee_rules (
  id bigint generated always as identity primary key,
  contract_id uuid references public.company_contracts,
  company_id uuid references public.companies,
  modality_id bigint references public.service_modalities,
  vehicle_type_id bigint references public.vehicle_types,
  monthly_units_from integer not null default 0 check (monthly_units_from >= 0),
  monthly_units_to integer,
  percent_bp integer not null default 0 check (percent_bp between 0 and 10000), -- 1000 = 10%
  fixed_cents bigint not null default 0 check (fixed_cents >= 0),
  min_cents bigint check (min_cents >= 0),
  max_cents bigint check (max_cents >= 0),
  valid_from date not null default current_date,
  valid_to date,
  active boolean not null default true,
  check (monthly_units_to is null or monthly_units_to >= monthly_units_from),
  check (max_cents is null or min_cents is null or max_cents >= min_cents)
);

-- Condições de cancelamento e liberação. Sem empresa = padrão da MLOG.
create table public.commercial_rules (
  id bigint generated always as identity primary key,
  company_id uuid references public.companies,
  free_cancel_hours integer not null default 24 check (free_cancel_hours between 0 and 720),
  late_cancel_bp integer not null default 0 check (late_cancel_bp between 0 and 10000),
  late_cancel_professional_bp integer not null default 10000 check (late_cancel_professional_bp between 0 and 10000),
  release_days integer not null default 0 check (release_days between 0 and 90),
  requires_invoice boolean not null default true,
  unique nulls not distinct (company_id)
);

-- Serviços ----------------------------------------------------------------
create table public.services (
  id uuid primary key default gen_random_uuid(),
  code bigint generated always as identity unique,
  company_id uuid not null references public.companies,
  modality_id bigint not null references public.service_modalities,
  status public.service_status not null default 'available',
  origin text not null,
  origin_region_id bigint not null references public.regions,
  destination text,
  destination_region_id bigint references public.regions,
  starts_at timestamptz not null,
  due_at timestamptz,
  vehicle_type_id bigint references public.vehicle_types,
  vehicle_id uuid references public.vehicles,
  professional_id uuid references public.professionals,
  weight_kg numeric(12, 2) check (weight_kg >= 0),
  volume_m3 numeric(12, 3) check (volume_m3 >= 0),
  unit_price_cents bigint not null check (unit_price_cents > 0),
  units integer not null default 1 check (units > 0), -- diárias; 1 no frete
  professional_invoice text, -- número da nota fiscal do profissional
  notes text,
  created_by uuid references public.profiles default auth.uid(),
  created_at timestamptz not null default now(),
  check (due_at is null or due_at >= starts_at)
);
create index on public.services (company_id, created_at desc);
create index on public.services (professional_id, created_at desc);
create index on public.services (status);
create table public.service_applications (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services,
  professional_id uuid not null references public.professionals,
  status public.application_status not null,
  created_at timestamptz not null default now(),
  unique (service_id, professional_id)
);
create index on public.service_applications (professional_id);
create table public.service_status_history (
  id bigint generated always as identity primary key,
  service_id uuid not null references public.services,
  from_status public.service_status,
  to_status public.service_status not null,
  reason text,
  changed_by uuid default auth.uid(),
  changed_at timestamptz not null default now()
);
create index on public.service_status_history (service_id);
create table public.service_occurrences (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services,
  severity text not null check (severity in ('low', 'medium', 'high')),
  description text not null,
  resolution text,
  resolved_at timestamptz,
  created_by uuid references public.profiles default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.service_occurrences (service_id);
create table public.service_proofs (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services,
  storage_path text not null,
  receiver_name text,
  created_by uuid references public.profiles default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.service_proofs (service_id);
create table public.service_compliance (
  service_id uuid primary key references public.services,
  ciot text,
  legal_minimum_cents bigint,
  checked_by uuid references public.profiles,
  checked_at timestamptz
);
create table public.service_reviews (
  service_id uuid primary key references public.services,
  rating smallint not null check (rating between 1 and 5),
  comment text,
  created_by uuid references public.profiles default auth.uid(),
  created_at timestamptz not null default now()
);

-- Financeiro --------------------------------------------------------------
create table public.service_financials (
  service_id uuid primary key references public.services,
  contracted_cents bigint not null check (contracted_cents > 0),
  fee_cents bigint not null check (fee_cents >= 0),
  professional_cents bigint not null check (professional_cents > 0),
  total_cents bigint not null,
  rule_snapshot jsonb not null,
  created_at timestamptz not null default now(),
  check (total_cents = professional_cents + fee_cents),
  check (professional_cents = contracted_cents)
);
create table public.ledger_accounts (
  id bigint generated always as identity primary key,
  kind public.ledger_account_kind not null,
  company_id uuid references public.companies,
  professional_id uuid references public.professionals,
  unique nulls not distinct (kind, company_id, professional_id),
  check (case
    when kind in ('company_credit', 'company_reserved') then company_id is not null and professional_id is null
    when kind in ('professional_held', 'professional_payable', 'professional_blocked') then professional_id is not null and company_id is null
    else company_id is null and professional_id is null end)
);
create table public.ledger_transactions (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique, -- ordem do extrato e número do lançamento
  kind text not null check (kind in
    ('deposit', 'company_refund', 'reserve', 'cancellation', 'service_confirmed', 'release', 'block', 'unblock',
     'payout', 'reversal')),
  service_id uuid references public.services,
  reverses_id uuid unique references public.ledger_transactions,
  description text not null check (length(trim(description)) > 2),
  request_key uuid unique, -- evita lançar duas vezes o mesmo pedido
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  check ((kind = 'reversal') = (reverses_id is not null))
);
create index on public.ledger_transactions (service_id);
create table public.ledger_entries (
  id bigint generated always as identity primary key,
  transaction_id uuid not null references public.ledger_transactions,
  account_id bigint not null references public.ledger_accounts,
  direction public.ledger_direction not null,
  amount_cents bigint not null check (amount_cents > 0)
);
create index on public.ledger_entries (transaction_id);
create index on public.ledger_entries (account_id);
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null unique references public.ledger_transactions,
  method text not null default 'manual',
  paid_on date not null,
  reference text,
  payment_account_id uuid references public.payment_accounts, -- conta usada no repasse
  proof_path text,
  created_at timestamptz not null default now()
);
-- Serviços pagos em cada repasse. O repasse estornado deixa de contar.
create table public.payout_services (
  transaction_id uuid not null references public.ledger_transactions,
  service_id uuid not null references public.services,
  primary key (transaction_id, service_id)
);
create index on public.payout_services (service_id);
create table public.reconciliations (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  period_from date,
  period_to date,
  created_by uuid references public.profiles default auth.uid(),
  created_at timestamptz not null default now()
);
create table public.reconciliation_items (
  id bigint generated always as identity primary key,
  reconciliation_id uuid not null references public.reconciliations,
  occurred_on date not null,
  description text,
  amount_cents bigint not null,
  external_id text, -- identificador da linha no arquivo do banco
  payment_id uuid unique references public.payments,
  note text, -- explica linha sem lançamento, como tarifa bancária
  confirmed_by uuid references public.profiles
);
create index on public.reconciliation_items (reconciliation_id);
create unique index on public.reconciliation_items (external_id, occurred_on, amount_cents) where external_id is not null;

-- Site, avisos e auditoria ------------------------------------------------
create table public.contact_requests (
  id uuid primary key default gen_random_uuid(),
  kind public.contact_kind not null,
  name text not null check (length(name) between 2 and 120),
  company_name text check (length(company_name) <= 160),
  email text not null check (length(email) <= 200 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text not null check (phone ~ '^[0-9]{10,11}$'),
  city text check (length(city) <= 100),
  message text check (length(message) <= 2000),
  status public.contact_status not null default 'new',
  created_at timestamptz not null default now()
);
create index on public.contact_requests (status, created_at desc);
create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  service_id uuid references public.services,
  title text not null,
  body text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  table_name text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_log (table_name, record_id);
