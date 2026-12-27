-- Pagamento por entrega: valor por parada vezes a quantidade de paradas. Em arquivo próprio porque o valor novo só pode ser usado na transação seguinte.
alter type public.pricing_unit add value if not exists 'per_stop';
