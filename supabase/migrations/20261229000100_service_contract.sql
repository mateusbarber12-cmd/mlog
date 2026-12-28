-- Contrato de cada serviço: texto montado com os dados da oferta, mostrado antes do aceite e guardado sem mudança.
create table public.service_contracts (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id), company_id uuid not null references public.companies (id), professional_id uuid not null references public.professionals (id),
  body text not null, body_hash text not null, plate text,
  published_at timestamptz not null, applied_at timestamptz, chosen_at timestamptz, accepted_at timestamptz not null default now(),
  signer_name text not null, signer_email text, by_mlog boolean not null default false
);
comment on table public.service_contracts is 'Contrato aceito em cada serviço. Uma nova contratação do mesmo serviço gera outra linha.';
create index on public.service_contracts (service_id, accepted_at desc);
create index on public.service_contracts (professional_id);
create index on public.service_contracts (company_id);
alter table public.service_contracts enable row level security;
revoke all on public.service_contracts from anon, authenticated;
create trigger immutable_rows before update or delete on public.service_contracts for each row execute function private.block_change();
create trigger immutable_table before truncate on public.service_contracts for each statement execute function private.block_change();

create function private.brl(c bigint) returns text language sql immutable set search_path = '' as $$ select 'R$ ' || translate(to_char(c / 100.0, 'FM999G999G990D00'), ',.', '.,') $$;
create function private.doc_text(d text) returns text language sql immutable set search_path = '' as $$
  select case when length(d) = 14 then 'CNPJ ' || regexp_replace(d, '^(..)(...)(...)(....)(..)$', '\1.\2.\3/\4-\5') else 'CPF ' || regexp_replace(d, '^(...)(...)(...)(..)$', '\1.\2.\3-\4') end $$;
-- Texto digitado vira uma linha só, para não criar títulos nem cláusulas falsas.
create function private.one_line(t text) returns text language sql immutable set search_path = '' as $$ select nullif(rtrim(trim(regexp_replace(t, '\s+', ' ', 'g')), '. '), '') $$;

-- Vale para todos depois que os termos forem publicados. Nas contas de teste já aparece, com a marca de teste.
create function private.service_contract_on(s public.services) returns boolean language sql stable security definer set search_path = '' as $$
  select (select is_test from public.companies where id = s.company_id) or (private.current_contract('company') is not null
    and private.current_contract((select case kind when 'freight' then 'carrier' else 'professional' end from public.service_modalities where id = s.modality_id)) is not null) $$;

create function private.service_contract_text(s public.services) returns text language plpgsql stable security definer set search_path = '' as $$
declare c public.companies; p public.professionals; m public.service_modalities; g public.contract_settings; freight boolean; pay bigint; owned boolean; t text; dress text; place text;
  at_ constant text := 'DD/MM/YYYY "às" HH24:MI';
begin
  select * into strict c from public.companies where id = s.company_id;
  select * into strict p from public.professionals where id = s.professional_id;
  select * into strict m from public.service_modalities where id = s.modality_id;
  select * into g from public.contract_settings;
  freight := m.kind = 'freight';
  select professional_cents into strict pay from public.service_financials where service_id = s.id;
  select string_agg(case x when 'closed_shoes' then 'sapato fechado' when 'vest' then 'colete refletivo' when 'trousers' then 'calça comprida' when 'boots' then 'botina de segurança' when 'helmet' then 'capacete' when 'gloves' then 'luvas' end, ', ') into dress from unnest(s.dress) x;
  place := (select r.city || '/' || r.state from public.regions r where r.id = s.origin_region_id);
  t := case when c.is_test then E'TESTE, SEM VALIDADE. Este contrato foi gerado por uma conta de teste.\n' else '' end
    || E'1. QUEM SÃO AS PARTES\n1.1. CONTRATANTE: ' || private.one_line(c.legal_name) || ', ' || private.doc_text(c.cnpj) || coalesce(', ' || private.one_line(concat_ws(', ', c.street, c.street_number, c.district, c.city || '/' || c.state)), '') || '.'
    || E'\n1.2. CONTRATADO: ' || private.one_line(p.full_name) || ', ' || private.doc_text(coalesce(p.business_cnpj, p.cpf)) || coalesce(', ' || p.city || '/' || p.state, '') || case when freight and p.rntrc is not null then ', RNTRC ' || p.rntrc else '' end || '.'
    || E'\n1.3. INTERMEDIADORA: ' || coalesce(g.legal_name || ', ' || private.doc_text(g.cnpj), 'Mlog') || ', responsável pela plataforma. Ela aproxima as partes e não executa o serviço.'
    || E'\n\n2. O SERVIÇO\n2.1. Serviço nº ' || s.code || ': ' || m.name || '.'
    || E'\n2.2. Início: ' || to_char(s.starts_at at time zone 'America/Bahia', at_) || '.' || coalesce(' Término previsto: ' || to_char(s.due_at at time zone 'America/Bahia', at_) || '.', '')
    || E'\n2.3. Local: ' || private.one_line(s.origin) || ', ' || place || '.'
    || coalesce(' Destino: ' || private.one_line(concat_ws(', ', s.destination, (select r.city || '/' || r.state from public.regions r where r.id = s.destination_region_id))) || '.', '')
    || coalesce(' Paradas: ' || s.stops || '.', '') || coalesce(' Bairros: ' || private.one_line(s.areas) || '.', '')
    || coalesce(E'\n2.4. Tipo de veículo: ' || (select name from public.vehicle_types where id = s.vehicle_type_id) || case when freight then ', do Contratado.' else ', da Contratante.' end, '')
    || E'\n\n3. VALOR E PAGAMENTO\n3.1. A Contratante paga ao Contratado ' || private.brl(s.unit_price_cents) || case m.unit when 'per_day' then ' por diária' when 'per_stop' then ' por entrega' else case when freight then ' pela carga' else ' pelo serviço' end end
    || case when m.unit = 'per_day' then ', por ' || s.units || case when s.units = 1 then ' diária' else ' diárias' end when m.unit = 'per_stop' then ', por ' || s.units || case when s.units = 1 then ' entrega' else ' entregas' end else '' end || '. Total: ' || private.brl(pay) || '.'
    || E'\n3.2. O total sai do saldo reservado pela Contratante e é liberado depois da confirmação do serviço, para a conta indicada pelo Contratado. A taxa da Mlog é paga pela Contratante, por fora, e não é descontada deste valor.'
    || case when freight then E'\n3.3. Combustível, ajudante e descarga ficam por conta do Contratado e já estão no valor.' || case s.toll when 'company' then ' O vale-pedágio de ' || private.brl(s.toll_cents) || ' é fornecido à parte pela Contratante.' when 'none' then ' Não há pedágio informado no trajeto.' else '' end
       else E'\n3.3. O valor já inclui a alimentação e o deslocamento do Contratado até o local de início, salvo se as condições da cláusula 4 disserem o contrário.' end
    || E'\n\n4. CONDIÇÕES DA OFERTA\n4.1. Vestimenta e equipamentos: ' || coalesce(dress, 'sapato fechado, colete refletivo') || coalesce('. ' || private.one_line(s.dress_note), '') || '.'
    || case when freight then E'\n4.2. Carga: ' || concat_ws(', ', case s.load_kind when 'full' then 'lotação' when 'partial' then 'fracionada' end, case s.cargo when 'general' then 'carga geral' when 'neo' then 'neogranel' when 'chilled' then 'frigorificada ou aquecida' when 'bulk' then 'granel sólido' end, case when s.dedicated then 'dedicada' end, s.distance_km || ' km estimados', trim(to_char(s.weight_kg, 'FM999999990')) || ' kg') || '. Agendamento: ' || coalesce(private.one_line(s.appointment), 'sem hora marcada') || '.'
       || case s.insurance_by when 'company' then ' Seguro da carga contratado pela Contratante.' when 'driver' then ' Seguro da carga contratado pelo Contratado.' else '' end else '' end
    || E'\n4.3. Observações da Contratante: ' || coalesce(private.one_line(s.notes), 'nenhuma') || '.'
    || E'\n\n5. REGRAS DO SERVIÇO\n5.1. O Contratado trabalha por conta própria, sem exclusividade, e aceitou esta oferta por escolha dele.'
    || E'\n5.2. O limite é de 12 horas de serviço por dia, já contadas as pausas, com pelo menos 11 horas de descanso entre um dia e outro. Se a lei fixar limite menor, vale a lei.'
    || E'\n5.3. Dias, paradas ou atividades a mais só valem se as duas partes concordarem e registrarem na plataforma.'
    || E'\n5.4. No início e no fim, o Contratado registra o serviço na plataforma e envia o comprovante. Danos, multas e atrasos são registrados com fotos, e quem for apontado como responsável é ouvido antes de qualquer cobrança.'
    || E'\n5.5. Cancelamento, contestação e pagamento seguem os prazos mostrados na página do serviço.'
    || E'\n5.6. Valem também os Termos e Condições de Uso que cada parte aceitou na plataforma.';
  -- Sem carga, a cláusula 4.2 não existe: renumera para não pular.
  if not freight then t := replace(t, E'\n4.3. Observações', E'\n4.2. Observações'); end if;
  return t;
end $$;

create function private.keep_service_contract(sid uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s public.services; p public.professionals; t text; mine boolean;
begin
  select * into strict s from public.services where id = sid;
  if not private.service_contract_on(s) then return; end if;
  select * into strict p from public.professionals where id = s.professional_id;
  t := private.service_contract_text(s); mine := coalesce(p.id = private.my_professional(), false);
  insert into public.service_contracts (service_id, company_id, professional_id, body, body_hash, plate, published_at, applied_at, chosen_at, signer_name, signer_email, by_mlog)
  values (s.id, s.company_id, p.id, t, encode(sha256(convert_to(t, 'UTF8')), 'hex'), (select plate from public.vehicles where id = s.vehicle_id), s.created_at,
    (select created_at from public.service_applications where service_id = s.id and professional_id = p.id), (select max(changed_at) from public.service_status_history where service_id = s.id and to_status = 'professional_selected'),
    p.full_name, (select email from auth.users where id = auth.uid()), not mine);
end $$;

-- Antes do aceite devolve o texto para leitura; depois, o que foi guardado.
create function public.service_contract(p_service uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s public.services; k public.service_contracts;
begin
  if not coalesce(private.can_see_service(p_service), false) then return null; end if;
  select * into s from public.services where id = p_service;
  if s.professional_id is null then return null; end if;
  if s.status = 'professional_selected' then
    -- Antes do aceite, só o profissional escolhido e a equipe leem: o texto traz o documento dele.
    if not (private.is_staff() or coalesce(s.professional_id = private.my_professional(), false)) then return null; end if;
    return case when private.service_contract_on(s) then jsonb_build_object('code', s.code, 'body', private.service_contract_text(s), 'accepted_at', null) end;
  end if;
  select * into k from public.service_contracts where service_id = s.id and professional_id = s.professional_id order by accepted_at desc limit 1;
  if k.id is null then return null; end if;
  return jsonb_build_object('code', s.code, 'body', k.body, 'hash', k.body_hash, 'plate', k.plate, 'published_at', k.published_at, 'applied_at', k.applied_at, 'chosen_at', k.chosen_at, 'accepted_at', k.accepted_at, 'signer', k.signer_name, 'by_mlog', k.by_mlog);
end $$;

CREATE OR REPLACE FUNCTION public.answer_choice(p_service uuid, p_accept boolean, p_vehicle uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services := private.service_for(p_service, 'professional'); p public.professionals; why text;
begin
  perform private.require_status(s, 'professional_selected');
  if not p_accept then
    perform private.reopen(s, 'declined', 'Profissional recusou');
    perform private.notify_company(s.company_id, s.id, 'O profissional recusou o serviço ' || s.code, 'Escolha outra pessoa.');
    return;
  end if;
  if s.starts_at <= now() then perform private.fail('offer_expired'); end if;
  select * into strict p from public.professionals where id = s.professional_id for update;
  why := private.eligibility(s, p);
  if why is not null then perform private.fail(why); end if;
  if exists (select 1 from public.service_modalities where id = s.modality_id and kind = 'freight') then
    if not exists (select 1 from public.vehicles v where v.id = p_vehicle and v.owner_professional_id = p.id and private.vehicle_ok(v, s)) then perform private.fail('invalid_vehicle'); end if;
    update public.services set vehicle_id = p_vehicle where id = s.id;
  end if;
  update public.service_applications set status = 'accepted' where service_id = s.id and professional_id = p.id;
  perform private.keep_service_contract(s.id);
  perform private.move_service(s.id, 'awaiting_pickup');
  perform private.notify_company(s.company_id, s.id, p.full_name || ' aceitou o serviço ' || s.code);
end $function$;

revoke all on function private.brl(bigint), private.doc_text(text), private.one_line(text), private.service_contract_on(public.services), private.service_contract_text(public.services), private.keep_service_contract(uuid), public.service_contract(uuid) from public, anon;
grant execute on function public.service_contract(uuid) to authenticated;
