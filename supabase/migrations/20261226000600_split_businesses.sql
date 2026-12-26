-- Diárias e viagens ficam só com motorista e ajudante. As outras funções são atendidas pela terceirização.
-- As modalidades continuam guardadas e podem ser reativadas em Regras comerciais.
update public.service_modalities set active = false where worker_kind in ('logistics', 'general_services');
-- Banco de talentos: quem procura vaga nas funções terceirizadas.
alter type public.contact_kind add value if not exists 'candidate';
