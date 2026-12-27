-- Transportador autônomo de cargas (TAC): dirige o próprio veículo. Fica em migração separada porque o valor novo só pode ser usado depois de gravado.
alter type public.professional_kind add value if not exists 'carrier' after 'driver';
