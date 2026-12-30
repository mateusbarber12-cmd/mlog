-- Conclusão com todos os canhotos: várias fotos, quantidade conferida com as entregas da carga e explicação quando falta algum.
alter table public.services
  add column stubs int check (stubs between 0 and 500),
  add column stub_note text check (length(stub_note) between 5 and 500);
comment on column public.services.stubs is 'Canhotos assinados que o profissional informou ao concluir. Vazio quando o serviço não tem entrega, como o de ajudante.';

drop function public.deliver_service(uuid, text, text);
create function public.deliver_service(p_service uuid, p_paths text[], p_receiver text default null, p_stubs int default null, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.services := private.service_for(p_service, 'professional'); files text[]; f text; k text; note text := nullif(trim(p_note), '');
begin
  perform private.require_status(s, 'in_progress', 'delivered');
  select kind into k from public.service_modalities where id = s.modality_id;
  select array_agg(distinct x) into files from unnest(p_paths) x where x is not null;
  if files is null then perform private.fail('missing_file'); end if;
  if cardinality(files) > 30 then perform private.fail('too_many_proofs'); end if;
  foreach f in array files loop perform private.require_file(f, 'service/' || s.id); end loop;
  if s.status = 'in_progress' then
    if k = 'helper_daily' then
      if length(trim(coalesce(p_receiver, ''))) not between 3 and 120 then perform private.fail('missing_receiver'); end if;
    else
      if p_stubs is null or p_stubs not between 0 and 500 then perform private.fail('missing_stubs'); end if;
      if p_stubs < greatest(coalesce(s.stops, 1), 1) and length(coalesce(note, '')) not between 5 and 500 then perform private.fail('stubs_short'); end if;
      if note is not null and length(note) not between 5 and 500 then perform private.fail('stubs_short'); end if;
      update public.services set stubs = p_stubs, stub_note = note where id = s.id;
    end if;
  end if;
  insert into public.service_proofs (service_id, storage_path, receiver_name) select s.id, x, nullif(left(trim(p_receiver), 120), '') from unnest(files) x;
  if s.status = 'in_progress' then
    update public.services set confirm_reminded = false, confirm_by = now() + make_interval(hours => coalesce((select (rule_snapshot #>> '{commercial,confirm_hours}')::int from public.service_financials where service_id = s.id), 72)) where id = s.id;
    perform private.move_service(s.id, 'delivered');
    perform private.notify_company(s.company_id, s.id, 'Serviço ' || s.code || ' concluído',
      case when k = 'helper_daily' then 'Confira o comprovante e confirme.' when note is not null then 'Confira as fotos e o aviso sobre os canhotos antes de confirmar.' else 'Confira as fotos dos canhotos e confirme.' end || ' Sem resposta no prazo, a confirmação é automática.');
  end if;
end $$;
revoke all on function public.deliver_service(uuid, text[], text, int, text) from public, anon;
grant execute on function public.deliver_service(uuid, text[], text, int, text) to authenticated;

CREATE OR REPLACE FUNCTION public.service_view(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services; f public.service_financials; owner boolean; money boolean; agreed boolean; r jsonb;
begin
  if not coalesce(private.can_see_service(p_id), false) then return null; end if;
  select * into strict s from public.services where id = p_id;
  select * into f from public.service_financials where service_id = p_id;
  owner := s.company_id in (select private.my_companies());
  money := owner or private.has_role('admin', 'finance');
  agreed := s.status in ('awaiting_pickup', 'in_progress', 'delivered', 'awaiting_payment', 'paid') or private.is_staff();
  select private.service_card(s) || jsonb_build_object(
    'company_id', s.company_id, 'professional_id', s.professional_id, 'created_at', s.created_at, 'invoice', s.professional_invoice,
    'fee_cents', case when money then f.fee_cents end, 'total_cents', case when money then f.total_cents end,
    'free_cancel_hours', f.rule_snapshot #> '{commercial,free_cancel_hours}', 'late_cancel_bp', case when owner or private.is_staff() then f.rule_snapshot #> '{commercial,late_cancel_bp}' end,
    'release_days', f.rule_snapshot #> '{commercial,release_days}', 'requires_invoice', f.rule_snapshot #> '{commercial,requires_invoice}',
    'requires_ciot', m.requires_ciot, 'ciot', k.ciot, 'toll_voucher', k.toll_voucher, 'insurer', k.insurer, 'policy', k.policy, 'offer_price_cents', s.offer_price_cents,
    'favorite', case when owner and s.professional_id is not null then exists (select 1 from public.company_favorites x where x.company_id = s.company_id and x.professional_id = s.professional_id) end, 'payment', case when s.status <> 'cancelled' then private.payment_status(null, 'service', s.id) end,
    'released', exists (select 1 from public.ledger_transactions where service_id = s.id and kind = 'release'),
    'company_contact', case when agreed then jsonb_build_object('name', c.contact_name, 'phone', c.phone) end,
    'professional', case when p.id is not null then jsonb_build_object('name', p.full_name, 'phone', case when agreed then p.phone end, 'cnh', p.cnh_category, 'photo', private.photo_version(p.id)) end,
    'plate', case when agreed then v.plate end, 'rating', w.rating, 'rating_comment', w.comment,
    'history', (select coalesce(jsonb_agg(jsonb_build_object('to', h.to_status, 'reason', h.reason, 'at', h.changed_at) order by h.id), '[]') from public.service_status_history h where h.service_id = s.id),
    'stubs', s.stubs, 'stub_note', s.stub_note, 'proofs', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'receiver', x.receiver_name, 'at', x.created_at) order by x.created_at), '[]') from public.service_proofs x where x.service_id = s.id),
    'occurrences', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'severity', x.severity, 'description', x.description, 'resolution', x.resolution, 'at', x.created_at, 'kind', x.kind, 'category', x.category, 'happened_at', x.happened_at, 'place', x.place, 'injured', x.injured, 'police_report', x.police_report,
      'fine_number', x.fine_number, 'amount_cents', x.amount_cents, 'due_on', x.due_on, 'files', (select coalesce(jsonb_agg(y.id order by y.created_at), '[]') from public.occurrence_files y where y.occurrence_id = x.id)) order by x.created_at), '[]') from public.service_occurrences x where x.service_id = s.id and private.can_see_occurrence(x.id))) into r
  from public.service_modalities m join public.companies c on c.id = s.company_id left join public.professionals p on p.id = s.professional_id
    left join public.vehicles v on v.id = s.vehicle_id left join public.service_compliance k on k.service_id = s.id left join public.service_reviews w on w.service_id = s.id
  where m.id = s.modality_id;
  return r;
end $function$;
