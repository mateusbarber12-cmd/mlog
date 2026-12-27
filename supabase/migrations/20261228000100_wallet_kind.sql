-- Reembolso pedido fica separado do saldo livre até o parceiro devolver. Migração própria porque o valor novo só vale depois de gravado.
alter type public.ledger_account_kind add value if not exists 'company_refunding' after 'company_reserved';
