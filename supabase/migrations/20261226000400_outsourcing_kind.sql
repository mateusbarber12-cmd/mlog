-- Pedido de cotação de terceirização. Fica separada porque o Postgres só permite usar o valor novo depois de gravado.
alter type public.contact_kind add value if not exists 'outsourcing';
