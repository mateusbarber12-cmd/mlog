-- Novas funções de profissional. Fica separada porque o Postgres só permite usar o valor novo depois de gravado.
alter type public.professional_kind add value if not exists 'logistics';
alter type public.professional_kind add value if not exists 'general_services';
