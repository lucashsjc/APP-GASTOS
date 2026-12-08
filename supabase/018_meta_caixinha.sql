-- Meta da caixinha: juntar um valor até um mês (ex.: R$ 2.000 até julho), com um nome opcional.
-- Fica na mesma linha da tabela cofrinho (uma por usuário). Rodar no Supabase: SQL Editor → New query →
-- colar → Run. Pode rodar mais de uma vez.

alter table cofrinho add column if not exists meta_nome text not null default '';
alter table cofrinho add column if not exists meta_valor integer check (meta_valor is null or meta_valor > 0);
alter table cofrinho add column if not exists meta_prazo text check (meta_prazo is null or meta_prazo ~ '^\d{4}-\d{2}$');
