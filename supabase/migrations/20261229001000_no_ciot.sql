-- A Mlog não registra nem aprova CIOT. Quando a lei exigir, ele é tratado por quem contrata o transporte, fora da plataforma.
-- Os números já registrados ficam guardados no histórico (service_compliance.ciot).
update public.service_modalities set requires_ciot = false where requires_ciot;
drop function public.set_ciot(uuid, text);
