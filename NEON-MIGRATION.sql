-- Execute este arquivo uma vez no SQL Editor do Neon.
-- O site usa o valor estimado do pedido para exibir o total no painel.
ALTER TABLE public.pedidos
ADD COLUMN IF NOT EXISTS valor NUMERIC(10,2) NOT NULL DEFAULT 0;
