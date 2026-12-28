-- Cancelar um serviço avisa também quem se candidatou, e não só quem já tinha sido escolhido.
CREATE OR REPLACE FUNCTION public.cancel_service(p_service uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.services := private.service_for(p_service, 'company'); own boolean := s.company_id in (select private.my_companies());
begin
  perform private.require_note(p_reason);
  if own then perform private.require_status(s, 'available', 'negotiating', 'professional_selected', 'awaiting_pickup');
  else perform private.require_status(s, 'available', 'negotiating', 'professional_selected', 'awaiting_pickup', 'in_progress', 'delivered'); end if;
  -- Multa só depois do aceite: quem foi apenas escolhido ainda não assumiu o serviço.
  if s.status = 'professional_selected' then update public.services set professional_id = null where id = s.id; end if;
  update public.service_disputes set resolution = 'cancelled', note = p_reason, resolved_by = auth.uid(), resolved_at = now() where service_id = s.id and resolved_at is null;
  perform private.cancel_service(s.id, own);
  if s.professional_id is not null then perform private.start_payout(s.id); end if;
  if s.professional_id is not null then perform private.notify_professional(s.professional_id, s.id, 'Serviço ' || s.code || ' cancelado', p_reason); end if;
  if not own then perform private.notify_company(s.company_id, s.id, 'Serviço ' || s.code || ' cancelado pela MLOG', p_reason); end if;
  -- Quem se candidatou e ainda esperava resposta também fica sabendo. O motivo escrito pela empresa não vai para eles, e o aviso
  -- não leva ao serviço, que só abre para quem foi escolhido.
  if s.starts_at > now() and s.status in ('available', 'negotiating', 'professional_selected', 'awaiting_pickup') then
    perform private.notify_professional(a.professional_id, null, 'Serviço ' || s.code || ' cancelado', 'Você tinha se candidatado para ' || to_char(s.starts_at at time zone 'America/Bahia', 'DD/MM "às" HH24:MI') || '. Não precisa ir ao local.')
      from public.service_applications a where a.service_id = s.id and a.status = 'applied' and a.professional_id is distinct from s.professional_id;
  end if;
  perform private.move_service(s.id, 'cancelled', p_reason);
end $function$;
